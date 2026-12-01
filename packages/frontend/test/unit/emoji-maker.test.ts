/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test } from 'vitest';
import { crc32, encodeApng } from '@/utility/emoji-maker/apng-encoder.js';
import { encodeGif } from '@/utility/emoji-maker/gif-encoder.js';
import { PARTS_PRESETS, partsToDrawLayers } from '@/utility/emoji-maker/parts-catalog.js';
import { DRAW_TEMPLATES } from '@/utility/emoji-maker/templates.js';

function makeSolidFrame(w: number, h: number, r: number, g: number, b: number, a: number): Uint8ClampedArray {
	const arr = new Uint8ClampedArray(w * h * 4);
	for (let i = 0; i < w * h; i++) {
		arr[i * 4] = r;
		arr[i * 4 + 1] = g;
		arr[i * 4 + 2] = b;
		arr[i * 4 + 3] = a;
	}
	return arr;
}

describe('emoji-maker encoders and templates', () => {
	test('encodeApng produces valid PNG signature, acTL, fcTL, IDAT, fdAT, IEND with valid CRC32', async () => {
		const frames = [
			{ rgba: makeSolidFrame(4, 4, 255, 0, 0, 255), delayMs: 80 },
			{ rgba: makeSolidFrame(4, 4, 0, 255, 0, 128), delayMs: 80 },
		];
		const blob = await encodeApng({ width: 4, height: 4, frames, loops: 0 });
		expect(blob.type).toBe('image/apng');
		const buf = new Uint8Array(await blob.arrayBuffer());

		// PNG signature
		expect(Array.from(buf.subarray(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

		const view = new DataView(buf.buffer);
		const types: string[] = [];
		let pos = 8;
		while (pos < buf.length) {
			const len = view.getUint32(pos, false);
			const type = String.fromCharCode(buf[pos + 4], buf[pos + 5], buf[pos + 6], buf[pos + 7]);
			const storedCrc = view.getUint32(pos + 8 + len, false);
			const computedCrc = crc32(buf, pos + 4, pos + 8 + len);
			expect(storedCrc).toBe(computedCrc);
			types.push(type);
			pos += 12 + len;
		}
		expect(types).toEqual(['IHDR', 'acTL', 'fcTL', 'IDAT', 'fcTL', 'fdAT', 'IEND']);
	});

	test('encodeGif produces valid GIF89a header, NETSCAPE2.0, frame blocks, and trailer', async () => {
		const frames = [
			{ rgba: makeSolidFrame(4, 4, 255, 100, 50, 255), delayMs: 80 },
			{ rgba: makeSolidFrame(4, 4, 0, 0, 0, 0), delayMs: 80 },
		];
		const blob = encodeGif({ width: 4, height: 4, frames, loops: 0 });
		expect(blob.type).toBe('image/gif');
		const buf = new Uint8Array(await blob.arrayBuffer());
		const header = String.fromCharCode(...buf.subarray(0, 6));
		expect(header).toBe('GIF89a');
		expect(buf[buf.length - 1]).toBe(0x3b);
		// NETSCAPE2.0 string present
		const ascii = String.fromCharCode(...buf);
		expect(ascii).toContain('NETSCAPE2.0');
	});

	test('DRAW_TEMPLATES includes multi-layer nyanpuppu-style base and converts parts to layers', () => {
		const nyan = DRAW_TEMPLATES.find(t => t.id === 'nyanpuppu_base');
		expect(nyan).toBeDefined();
		const layers = nyan!.createLayers();
		expect(layers.length).toBe(5);
		expect(layers[0].name).toContain('ベース');
		expect(layers[2].name).toContain('目');
		expect(layers[3].name).toContain('口');

		const preset = PARTS_PRESETS[0];
		const converted = partsToDrawLayers(preset.parts);
		expect(converted.length).toBe(preset.parts.length);
	});
});
