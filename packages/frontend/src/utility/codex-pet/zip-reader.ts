/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;
const LOCAL_FILE_SIGNATURE = 0x04034b50;

const MAX_ENTRIES = 64;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 25 * 1024 * 1024;
const MAX_EOCD_SCAN = 65557; // 22 bytes fixed header + max 65535 bytes comment

export class ZipParseError extends Error {
	readonly code: 'INVALID_ARCHIVE' | 'UNSUPPORTED_COMPRESSION' | 'LIMIT_EXCEEDED';

	constructor(code: 'INVALID_ARCHIVE' | 'UNSUPPORTED_COMPRESSION' | 'LIMIT_EXCEEDED', message: string) {
		super(message);
		this.code = code;
	}
}

function normalizeZipEntryPath(rawPath: string): string | null {
	const unified = rawPath.replace(/\\/g, '/').replace(/^\/+/, '');
	if (!unified || unified.endsWith('/')) return null;

	const segments = unified.split('/').filter(Boolean);
	if (segments.length === 0) return null;
	if (segments.some(seg => seg === '..' || seg === '.')) return null;
	if (segments[0] === '__MACOSX') return null;

	const fileName = segments[segments.length - 1];
	if (fileName.startsWith('._')) return null;

	return segments.join('/');
}

function findEocdOffset(view: DataView, byteLength: number): number {
	const minOffset = Math.max(0, byteLength - MAX_EOCD_SCAN);
	for (let pos = byteLength - 22; pos >= minOffset; pos--) {
		if (view.getUint32(pos, true) === EOCD_SIGNATURE) {
			const commentLength = view.getUint16(pos + 20, true);
			if (pos + 22 + commentLength === byteLength) {
				return pos;
			}
		}
	}
	return -1;
}

async function inflateRawBytes(compressed: Uint8Array, expectedSize: number): Promise<Uint8Array> {
	if (typeof DecompressionStream === 'undefined') {
		throw new ZipParseError('UNSUPPORTED_COMPRESSION', 'DecompressionStream is not available in this browser');
	}

	const copy = new Uint8Array(compressed.byteLength);
	copy.set(compressed);
	const stream = new Blob([copy.buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
	const reader = stream.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;

	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		if (value) {
			total += value.byteLength;
			if (total > MAX_TOTAL_UNCOMPRESSED_BYTES || (expectedSize > 0 && total > expectedSize + 1024)) {
				await reader.cancel();
				throw new ZipParseError('LIMIT_EXCEEDED', 'Decompressed entry exceeds safety limit');
			}
			chunks.push(value);
		}
	}

	const output = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		output.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return output;
}

/**
 * Parses a ZIP buffer (Stored method 0 and Deflate method 8) into a normalized path map.
 */
export async function parseZipEntries(buffer: ArrayBuffer): Promise<Map<string, Uint8Array>> {
	const bytes = new Uint8Array(buffer);
	const view = new DataView(buffer);
	if (bytes.byteLength < 22) {
		throw new ZipParseError('INVALID_ARCHIVE', 'Buffer too small to be a ZIP archive');
	}

	const eocdOffset = findEocdOffset(view, bytes.byteLength);
	if (eocdOffset < 0) {
		throw new ZipParseError('INVALID_ARCHIVE', 'End of central directory record not found');
	}

	const totalEntries = view.getUint16(eocdOffset + 10, true);
	const centralDirSize = view.getUint32(eocdOffset + 12, true);
	const centralDirOffset = view.getUint32(eocdOffset + 16, true);

	if (totalEntries > MAX_ENTRIES) {
		throw new ZipParseError('LIMIT_EXCEEDED', 'Archive contains too many entries');
	}
	if (centralDirOffset + centralDirSize > eocdOffset) {
		throw new ZipParseError('INVALID_ARCHIVE', 'Corrupt central directory bounds');
	}

	const decoder = new TextDecoder('utf-8');
	const entries = new Map<string, Uint8Array>();
	let cursor = centralDirOffset;
	let totalUncompressed = 0;

	for (let i = 0; i < totalEntries; i++) {
		if (cursor + 46 > bytes.byteLength || view.getUint32(cursor, true) !== CENTRAL_DIR_SIGNATURE) {
			throw new ZipParseError('INVALID_ARCHIVE', 'Invalid central directory header');
		}

		const flags = view.getUint16(cursor + 8, true);
		const method = view.getUint16(cursor + 10, true);
		const compressedSize = view.getUint32(cursor + 20, true);
		const uncompressedSize = view.getUint32(cursor + 24, true);
		const fileNameLen = view.getUint16(cursor + 28, true);
		const extraLen = view.getUint16(cursor + 30, true);
		const commentLen = view.getUint16(cursor + 32, true);
		const localHeaderOffset = view.getUint32(cursor + 42, true);

		const nameStart = cursor + 46;
		const nameEnd = nameStart + fileNameLen;
		if (nameEnd + extraLen + commentLen > bytes.byteLength) {
			throw new ZipParseError('INVALID_ARCHIVE', 'Central directory entry overflows archive');
		}

		const rawName = decoder.decode(bytes.subarray(nameStart, nameEnd));
		cursor = nameEnd + extraLen + commentLen;

		const normalizedPath = normalizeZipEntryPath(rawName);
		if (!normalizedPath) continue;

		if ((flags & 0x0001) !== 0) {
			throw new ZipParseError('UNSUPPORTED_COMPRESSION', 'Encrypted ZIP entries are not supported');
		}
		if (uncompressedSize > MAX_TOTAL_UNCOMPRESSED_BYTES) {
			throw new ZipParseError('LIMIT_EXCEEDED', 'ZIP entry exceeds max allowed uncompressed size');
		}
		totalUncompressed += uncompressedSize;
		if (totalUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
			throw new ZipParseError('LIMIT_EXCEEDED', 'Total uncompressed archive size exceeds safety limit');
		}

		if (localHeaderOffset + 30 > bytes.byteLength || view.getUint32(localHeaderOffset, true) !== LOCAL_FILE_SIGNATURE) {
			throw new ZipParseError('INVALID_ARCHIVE', 'Invalid local file header');
		}

		const localNameLen = view.getUint16(localHeaderOffset + 26, true);
		const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
		const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
		const dataEnd = dataStart + compressedSize;

		if (dataEnd > bytes.byteLength) {
			throw new ZipParseError('INVALID_ARCHIVE', 'Compressed payload exceeds archive bounds');
		}

		const slice = bytes.subarray(dataStart, dataEnd);
		let extracted: Uint8Array;
		if (method === 0) {
			extracted = new Uint8Array(slice);
		} else if (method === 8) {
			extracted = await inflateRawBytes(slice, uncompressedSize);
		} else {
			throw new ZipParseError('UNSUPPORTED_COMPRESSION', `Unsupported ZIP compression method: ${method}`);
		}

		entries.set(normalizedPath, extracted);
	}

	return entries;
}
