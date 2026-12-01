/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export interface ApngFrameInput {
	rgba: Uint8ClampedArray;
	delayMs: number;
}

export interface EncodeApngOptions {
	width: number;
	height: number;
	frames: ApngFrameInput[];
	loops?: number;
}

const CRC_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let n = 0; n < 256; n++) {
		let c = n;
		for (let k = 0; k < 8; k++) {
			c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
		}
		table[n] = c >>> 0;
	}
	return table;
})();

export function crc32(bytes: Uint8Array, start = 0, end = bytes.length): number {
	let c = 0xffffffff;
	for (let i = start; i < end; i++) {
		c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
	}
	return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
	let s1 = 1;
	let s2 = 0;
	const MOD = 65521;
	for (let i = 0; i < bytes.length; i++) {
		s1 = (s1 + bytes[i]) % MOD;
		s2 = (s2 + s1) % MOD;
	}
	return ((s2 << 16) | s1) >>> 0;
}

function deflateStoredZlib(raw: Uint8Array): Uint8Array {
	const maxBlock = 65535;
	const blockCount = Math.max(1, Math.ceil(raw.length / maxBlock));
	const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
	let pos = 0;
	// zlib header (CMF=0x78, FLG=0x01: deflate, 32K window, no dict, FCHECK valid)
	out[pos++] = 0x78;
	out[pos++] = 0x01;

	let offset = 0;
	do {
		const len = Math.min(maxBlock, raw.length - offset);
		const isFinal = offset + len >= raw.length ? 1 : 0;
		out[pos++] = isFinal;
		out[pos++] = len & 0xff;
		out[pos++] = (len >>> 8) & 0xff;
		const nlen = (~len) & 0xffff;
		out[pos++] = nlen & 0xff;
		out[pos++] = (nlen >>> 8) & 0xff;
		if (len > 0) {
			out.set(raw.subarray(offset, offset + len), pos);
			pos += len;
		}
		offset += len;
	} while (offset < raw.length);

	const adler = adler32(raw);
	out[pos++] = (adler >>> 24) & 0xff;
	out[pos++] = (adler >>> 16) & 0xff;
	out[pos++] = (adler >>> 8) & 0xff;
	out[pos++] = adler & 0xff;
	return out.subarray(0, pos);
}

async function compressZlib(raw: Uint8Array): Promise<Uint8Array> {
	if (typeof CompressionStream === 'function') {
		try {
			const stream = new CompressionStream('deflate');
			const writer = stream.writable.getWriter();
			const copy = new Uint8Array(raw.byteLength);
			copy.set(raw);
			writer.write(copy);
			writer.close();
			const buf = await new Response(stream.readable).arrayBuffer();
			return new Uint8Array(buf);
		} catch {
			// Fall back to stored zlib blocks when CompressionStream('deflate') is unavailable
		}
	}
	return deflateStoredZlib(raw);
}

function buildScanlines(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
	const stride = width * 4;
	const out = new Uint8Array(height * (1 + stride));
	for (let y = 0; y < height; y++) {
		const rowOut = y * (1 + stride);
		out[rowOut] = 0; // filter type 0 (None)
		const srcStart = y * stride;
		out.set(rgba.subarray(srcStart, srcStart + stride), rowOut + 1);
	}
	return out;
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
	const chunk = new Uint8Array(12 + data.length);
	const view = new DataView(chunk.buffer);
	view.setUint32(0, data.length, false);
	chunk[4] = type.charCodeAt(0);
	chunk[5] = type.charCodeAt(1);
	chunk[6] = type.charCodeAt(2);
	chunk[7] = type.charCodeAt(3);
	chunk.set(data, 8);
	const crc = crc32(chunk, 4, 8 + data.length);
	view.setUint32(8 + data.length, crc, false);
	return chunk;
}

export async function encodeApng(options: EncodeApngOptions): Promise<Blob> {
	const { width, height, frames, loops = 0 } = options;
	if (frames.length === 0) {
		throw new Error('encodeApng requires at least one frame');
	}

	const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	const chunks: Uint8Array[] = [signature];

	// IHDR
	const ihdr = new Uint8Array(13);
	const ihdrView = new DataView(ihdr.buffer);
	ihdrView.setUint32(0, width, false);
	ihdrView.setUint32(4, height, false);
	ihdr[8] = 8; // bit depth
	ihdr[9] = 6; // color type RGBA
	ihdr[10] = 0; // compression
	ihdr[11] = 0; // filter
	ihdr[12] = 0; // interlace
	chunks.push(makeChunk('IHDR', ihdr));

	// acTL
	if (frames.length > 1) {
		const actl = new Uint8Array(8);
		const actlView = new DataView(actl.buffer);
		actlView.setUint32(0, frames.length, false);
		actlView.setUint32(4, loops, false);
		chunks.push(makeChunk('acTL', actl));
	}

	let seq = 0;
	for (let i = 0; i < frames.length; i++) {
		const frame = frames[i];
		const scanlines = buildScanlines(frame.rgba, width, height);
		const compressed = await compressZlib(scanlines);

		if (frames.length > 1) {
			const fctl = new Uint8Array(26);
			const fctlView = new DataView(fctl.buffer);
			fctlView.setUint32(0, seq++, false);
			fctlView.setUint32(4, width, false);
			fctlView.setUint32(8, height, false);
			fctlView.setUint32(12, 0, false); // x_offset
			fctlView.setUint32(16, 0, false); // y_offset
			const delayMs = Math.max(10, Math.round(frame.delayMs));
			fctlView.setUint16(20, delayMs, false);
			fctlView.setUint16(22, 1000, false);
			fctl[24] = 1; // dispose_op: APNG_DISPOSE_OP_BACKGROUND (clear before next frame)
			fctl[25] = 0; // blend_op: APNG_BLEND_OP_SOURCE
			chunks.push(makeChunk('fcTL', fctl));
		}

		if (i === 0) {
			chunks.push(makeChunk('IDAT', compressed));
		} else {
			const fdat = new Uint8Array(4 + compressed.length);
			const fdatView = new DataView(fdat.buffer);
			fdatView.setUint32(0, seq++, false);
			fdat.set(compressed, 4);
			chunks.push(makeChunk('fdAT', fdat));
		}
	}

	chunks.push(makeChunk('IEND', new Uint8Array(0)));
	const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
	const bytes = new Uint8Array(totalLen);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	return new Blob([bytes], { type: 'image/apng' });
}
