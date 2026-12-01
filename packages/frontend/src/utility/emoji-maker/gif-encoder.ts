/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export interface GifFrameInput {
	rgba: Uint8ClampedArray;
	delayMs: number;
}

export interface EncodeGifOptions {
	width: number;
	height: number;
	frames: GifFrameInput[];
	loops?: number;
}

const TRANSPARENT_INDEX = 255;

// 255-entry palette: 6x7x6 uniform RGB cube (252) + 3 grayscale steps + index 255 reserved for transparency
const GLOBAL_PALETTE = (() => {
	const pal = new Uint8Array(256 * 3);
	let idx = 0;
	for (let r = 0; r < 6; r++) {
		for (let g = 0; g < 7; g++) {
			for (let b = 0; b < 6; b++) {
				pal[idx * 3] = Math.round((r * 255) / 5);
				pal[idx * 3 + 1] = Math.round((g * 255) / 6);
				pal[idx * 3 + 2] = Math.round((b * 255) / 5);
				idx++;
			}
		}
	}
	const extraGrays = [64, 128, 192];
	for (const v of extraGrays) {
		pal[idx * 3] = v;
		pal[idx * 3 + 1] = v;
		pal[idx * 3 + 2] = v;
		idx++;
	}
	// Index 255: transparent placeholder
	pal[TRANSPARENT_INDEX * 3] = 0;
	pal[TRANSPARENT_INDEX * 3 + 1] = 0;
	pal[TRANSPARENT_INDEX * 3 + 2] = 0;
	return pal;
})();

function mapRgbaToIndices(rgba: Uint8ClampedArray, pixelCount: number): Uint8Array {
	const indices = new Uint8Array(pixelCount);
	for (let i = 0; i < pixelCount; i++) {
		const p = i * 4;
		if (rgba[p + 3] < 128) {
			indices[i] = TRANSPARENT_INDEX;
			continue;
		}
		const r = Math.round((rgba[p] * 5) / 255);
		const g = Math.round((rgba[p + 1] * 6) / 255);
		const b = Math.round((rgba[p + 2] * 5) / 255);
		indices[i] = (r * 42) + (g * 6) + b;
	}
	return indices;
}

function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
	const clearCode = 1 << minCodeSize;
	const endCode = clearCode + 1;
	const out: number[] = [];

	let curByte = 0;
	let curBits = 0;
	const emit = (code: number, width: number) => {
		curByte |= code << curBits;
		curBits += width;
		while (curBits >= 8) {
			out.push(curByte & 0xff);
			curByte >>>= 8;
			curBits -= 8;
		}
	};

	const table = new Map<number, number>();
	let codeSize = minCodeSize + 1;
	let nextCode = endCode + 1;

	const resetTable = () => {
		table.clear();
		codeSize = minCodeSize + 1;
		nextCode = endCode + 1;
	};

	emit(clearCode, codeSize);
	let prefix = indices[0];

	for (let i = 1; i < indices.length; i++) {
		const k = indices[i];
		const key = (prefix << 8) | k;
		const existing = table.get(key);
		if (existing !== undefined) {
			prefix = existing;
		} else {
			emit(prefix, codeSize);
			if (nextCode < 4096) {
				table.set(key, nextCode);
				if (nextCode === (1 << codeSize) && codeSize < 12) {
					codeSize++;
				}
				nextCode++;
			} else {
				emit(clearCode, codeSize);
				resetTable();
			}
			prefix = k;
		}
	}

	emit(prefix, codeSize);
	emit(endCode, codeSize);
	if (curBits > 0) {
		out.push(curByte & 0xff);
	}

	return new Uint8Array(out);
}

function pushSubBlocks(buf: number[], data: Uint8Array): void {
	let offset = 0;
	while (offset < data.length) {
		const len = Math.min(255, data.length - offset);
		buf.push(len);
		for (let i = 0; i < len; i++) {
			buf.push(data[offset + i]);
		}
		offset += len;
	}
	buf.push(0);
}

export function encodeGif(options: EncodeGifOptions): Blob {
	const { width, height, frames, loops = 0 } = options;
	if (frames.length === 0) {
		throw new Error('encodeGif requires at least one frame');
	}

	const buf: number[] = [];
	// Header: GIF89a
	buf.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);

	// Logical Screen Descriptor
	buf.push(width & 0xff, (width >>> 8) & 0xff);
	buf.push(height & 0xff, (height >>> 8) & 0xff);
	// Global Color Table Flag=1, Color Resolution=7, Sort=0, Size of GCT=7 (256 entries)
	buf.push(0xf7);
	buf.push(TRANSPARENT_INDEX); // Background Color Index
	buf.push(0x00); // Pixel Aspect Ratio

	// Global Color Table (768 bytes)
	for (let i = 0; i < GLOBAL_PALETTE.length; i++) {
		buf.push(GLOBAL_PALETTE[i]);
	}

	// NETSCAPE2.0 looping extension when animated
	if (frames.length > 1) {
		buf.push(
			0x21, 0xff, 0x0b,
			0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
			0x03, 0x01,
			loops & 0xff, (loops >>> 8) & 0xff,
			0x00,
		);
	}

	const pixelCount = width * height;
	const minCodeSize = 8;

	for (const frame of frames) {
		const delayCs = Math.max(2, Math.round(frame.delayMs / 10));
		// Graphic Control Extension: disposal=2 (restore to background), transparent=1
		buf.push(
			0x21, 0xf9, 0x04,
			0x09, // 0b000_010_0_1 -> disposal 2, user input 0, transparent flag 1
			delayCs & 0xff, (delayCs >>> 8) & 0xff,
			TRANSPARENT_INDEX,
			0x00,
		);

		// Image Descriptor
		buf.push(
			0x2c,
			0x00, 0x00, 0x00, 0x00,
			width & 0xff, (width >>> 8) & 0xff,
			height & 0xff, (height >>> 8) & 0xff,
			0x00, // No local color table, not interlaced
		);

		buf.push(minCodeSize);
		const indices = mapRgbaToIndices(frame.rgba, pixelCount);
		const lzw = lzwEncode(indices, minCodeSize);
		pushSubBlocks(buf, lzw);
	}

	// Trailer
	buf.push(0x3b);
	return new Blob([new Uint8Array(buf)], { type: 'image/gif' });
}
