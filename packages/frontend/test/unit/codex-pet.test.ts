/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { describe, expect, test, vi } from 'vitest';
import { nextTick } from 'vue';
import { cleanup, render } from '@testing-library/vue';
import type * as Misskey from 'misskey-js';
import MkCodexPetSprite from '@/components/MkCodexPetSprite.vue';
import {
	computeLookDirectionIndex,
	computeLookDirectionWithDeadzone,
	formatNotificationSpeech,
	getRowFrameCount,
	getRowFrameDurationMs,
	lookDirectionToCell,
} from '@/utility/codex-pet/animation.js';
import { BUILTIN_PETS, DIORAMA_THEMES, PET_ROW_NAMES } from '@/utility/codex-pet/types.js';
import { CODEX_PET_CREATION_PROMPT } from '@/utility/codex-pet/prompt.js';
import {
	PetImportError,
	detectSpriteVersionFromSize,
	parseCodexPetFiles,
	parseManifestJson,
	validateSpriteDimensions,
} from '@/utility/codex-pet/parser.js';
import { ZipParseError, parseZipEntries } from '@/utility/codex-pet/zip-reader.js';

function crc32(bytes: Uint8Array): number {
	let crc = 0xffffffff;
	for (let i = 0; i < bytes.length; i++) {
		crc ^= bytes[i];
		for (let j = 0; j < 8; j++) {
			const mask = -(crc & 1);
			crc = (crc >>> 1) ^ (0xedb88320 & mask);
		}
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function buildTestZip(
	files: { name: string; data: Uint8Array; method?: 0 | 8; compressedData?: Uint8Array }[],
): ArrayBuffer {
	const encoder = new TextEncoder();
	const localParts: Uint8Array[] = [];
	const centralParts: Uint8Array[] = [];
	let offset = 0;

	for (const file of files) {
		const nameBytes = encoder.encode(file.name);
		const method = file.method ?? 0;
		const payload = method === 8 ? (file.compressedData ?? file.data) : file.data;
		const crc = crc32(file.data);

		const localHeader = new Uint8Array(30 + nameBytes.length);
		const lv = new DataView(localHeader.buffer);
		lv.setUint32(0, 0x04034b50, true);
		lv.setUint16(4, 20, true);
		lv.setUint16(6, 0, true);
		lv.setUint16(8, method, true);
		lv.setUint16(10, 0, true);
		lv.setUint16(12, 0, true);
		lv.setUint32(14, crc, true);
		lv.setUint32(18, payload.length, true);
		lv.setUint32(22, file.data.length, true);
		lv.setUint16(26, nameBytes.length, true);
		lv.setUint16(28, 0, true);
		localHeader.set(nameBytes, 30);

		localParts.push(localHeader, payload);

		const centralHeader = new Uint8Array(46 + nameBytes.length);
		const cv = new DataView(centralHeader.buffer);
		cv.setUint32(0, 0x02014b50, true);
		cv.setUint16(4, 20, true);
		cv.setUint16(6, 20, true);
		cv.setUint16(8, 0, true);
		cv.setUint16(10, method, true);
		cv.setUint16(12, 0, true);
		cv.setUint16(14, 0, true);
		cv.setUint32(16, crc, true);
		cv.setUint32(20, payload.length, true);
		cv.setUint32(24, file.data.length, true);
		cv.setUint16(28, nameBytes.length, true);
		cv.setUint16(30, 0, true);
		cv.setUint16(32, 0, true);
		cv.setUint16(34, 0, true);
		cv.setUint16(36, 0, true);
		cv.setUint32(38, 0, true);
		cv.setUint32(42, offset, true);
		centralHeader.set(nameBytes, 46);

		centralParts.push(centralHeader);
		offset += localHeader.length + payload.length;
	}

	const centralDirSize = centralParts.reduce((sum, p) => sum + p.length, 0);
	const eocd = new Uint8Array(22);
	const ev = new DataView(eocd.buffer);
	ev.setUint32(0, 0x06054b50, true);
	ev.setUint16(4, 0, true);
	ev.setUint16(6, 0, true);
	ev.setUint16(8, files.length, true);
	ev.setUint16(10, files.length, true);
	ev.setUint32(12, centralDirSize, true);
	ev.setUint32(16, offset, true);
	ev.setUint16(20, 0, true);

	const totalLen = offset + centralDirSize + eocd.length;
	const out = new Uint8Array(totalLen);
	let pos = 0;
	for (const part of localParts) {
		out.set(part, pos);
		pos += part.length;
	}
	for (const part of centralParts) {
		out.set(part, pos);
		pos += part.length;
	}
	out.set(eocd, pos);
	return out.buffer;
}

describe('Codex Pet v2 look direction & cell mapping', () => {
	test('computes all 16 clockwise angles accurately', () => {
		const cx = 100;
		const cy = 100;
		// 0 deg (up)
		expect(computeLookDirectionIndex(cx, cy, 100, 0)).toBe(0);
		// 22.5 deg
		expect(computeLookDirectionIndex(cx, cy, cx + Math.sin((22.5 * Math.PI) / 180) * 100, cy - Math.cos((22.5 * Math.PI) / 180) * 100)).toBe(1);
		// 45 deg (up-right)
		expect(computeLookDirectionIndex(cx, cy, 200, 0)).toBe(2);
		// 90 deg (right)
		expect(computeLookDirectionIndex(cx, cy, 200, 100)).toBe(4);
		// 180 deg (down)
		expect(computeLookDirectionIndex(cx, cy, 100, 200)).toBe(8);
		// 270 deg (left)
		expect(computeLookDirectionIndex(cx, cy, 0, 100)).toBe(12);
		// 337.5 deg (up-left-ish)
		expect(computeLookDirectionIndex(cx, cy, cx + Math.sin((337.5 * Math.PI) / 180) * 100, cy - Math.cos((337.5 * Math.PI) / 180) * 100)).toBe(15);
		// 359 deg wraps cleanly to 0
		expect(computeLookDirectionIndex(cx, cy, cx + Math.sin((359 * Math.PI) / 180) * 100, cy - Math.cos((359 * Math.PI) / 180) * 100)).toBe(0);
	});

	test('maps look directions 0..15 to rows 9 and 10 cols 0..7', () => {
		expect(lookDirectionToCell(0)).toEqual({ row: 9, col: 0 });
		expect(lookDirectionToCell(7)).toEqual({ row: 9, col: 7 });
		expect(lookDirectionToCell(8)).toEqual({ row: 10, col: 0 });
		expect(lookDirectionToCell(15)).toEqual({ row: 10, col: 7 });
		expect(lookDirectionToCell(16)).toEqual({ row: 9, col: 0 });
		expect(lookDirectionToCell(-1)).toEqual({ row: 10, col: 7 });
	});

	test('returns null inside deadzone and direction outside deadzone', () => {
		expect(computeLookDirectionWithDeadzone(100, 100, 100, 100)).toBeNull();
		expect(computeLookDirectionWithDeadzone(100, 100, 110, 110, 24)).toBeNull();
		expect(computeLookDirectionWithDeadzone(100, 100, 150, 100, 24)).toBe(4);
	});

	test('matches official Codex Pet v2 frame counts (57 standard + 16 look = 73 used / 15 unused) and timings', () => {
		const standardTotal = PET_ROW_NAMES.reduce((sum, name) => sum + getRowFrameCount(name), 0);
		expect(standardTotal).toBe(57);
		expect(standardTotal + 16).toBe(73);
		expect(8 * 11 - (standardTotal + 16)).toBe(15);

		expect(getRowFrameCount('idle')).toBe(6);
		expect(getRowFrameCount('running-right')).toBe(8);
		expect(getRowFrameCount('waving')).toBe(4);
		expect(getRowFrameCount('jumping')).toBe(5);
		expect(getRowFrameCount('failed')).toBe(8);
		expect(getRowFrameCount('waiting')).toBe(6);
		expect(getRowFrameCount('running')).toBe(6);
		expect(getRowFrameCount('review')).toBe(6);

		expect(getRowFrameDurationMs('idle', 0)).toBe(280);
		expect(getRowFrameDurationMs('idle', 1)).toBe(110);
		expect(getRowFrameDurationMs('idle', 5)).toBe(320);
		expect(getRowFrameDurationMs('waving', 3)).toBe(280);
		expect(getRowFrameDurationMs('failed', 7)).toBe(240);
	});

	test('exposes updated Misskey builtin pet, 6 diorama themes including cafe, and Codex creation prompt', () => {
		expect(BUILTIN_PETS[0].id).toBe('builtin:misskey');
		expect(BUILTIN_PETS[0].displayName).toBe('ミスキー');
		expect(BUILTIN_PETS[0].spriteVersionNumber).toBe(2);
		expect(BUILTIN_PETS[0].spriteUrl).toBe('/client-assets/codex-pet/default-pet/spritesheet.webp?v=2');

		expect(DIORAMA_THEMES.map(d => d.id)).toEqual([
			'meadow',
			'cozy-room',
			'starry-terrace',
			'sakura-veranda',
			'cafe',
			'minimal',
		]);
		expect(DIORAMA_THEMES.find(d => d.id === 'cafe')?.backgroundUrl).toBe('/client-assets/codex-pet/diorama/cafe.webp?v=2');

		expect(CODEX_PET_CREATION_PROMPT).toContain('1536 x 2288');
		expect(CODEX_PET_CREATION_PROMPT).toContain('spriteVersionNumber');
	});
});

describe('Codex Pet manifest and dimension detection', () => {
	test('detects v2 vs v1 from canonical and scaled dimensions', () => {
		expect(detectSpriteVersionFromSize(1536, 2288)).toBe(2);
		expect(detectSpriteVersionFromSize(768, 1144)).toBe(2);
		expect(detectSpriteVersionFromSize(1536, 1872)).toBe(1);
		expect(detectSpriteVersionFromSize(768, 936)).toBe(1);
	});

	test('validates dimension boundaries', () => {
		expect(() => validateSpriteDimensions(1536, 2288)).not.toThrow();
		expect(() => validateSpriteDimensions(32, 32)).toThrow(PetImportError);
		expect(() => validateSpriteDimensions(1000, 100)).toThrow(PetImportError);
	});

	test('parses v2, v1 (default), and rejects invalid manifests', () => {
		const v2 = parseManifestJson(JSON.stringify({
			id: 'miko',
			displayName: 'Miko',
			description: 'desc',
			spriteVersionNumber: 2,
			spritesheetPath: 'spritesheet.webp',
		}));
		expect(v2.spriteVersionNumber).toBe(2);
		expect(v2.displayName).toBe('Miko');

		const v1 = parseManifestJson(JSON.stringify({
			id: 'legacy',
			displayName: 'Legacy',
		}));
		expect(v1.spriteVersionNumber).toBe(1);
		expect(v1.spritesheetPath).toBe('spritesheet.webp');

		expect(() => parseManifestJson('{broken')).toThrow(PetImportError);
		expect(() => parseManifestJson('[]')).toThrow(PetImportError);
	});
});

describe('Codex Pet ZIP reader and package parser', () => {
	test('extracts Stored entries and skips __MACOSX metadata', async () => {
		const encoder = new TextEncoder();
		const zipBuffer = buildTestZip([
			{ name: '__MACOSX/._pet.json', data: encoder.encode('garbage') },
			{ name: 'my-pet/pet.json', data: encoder.encode('{"id":"foo","displayName":"Foo","spriteVersionNumber":2}') },
			{ name: 'my-pet/spritesheet.webp', data: new Uint8Array([82, 73, 70, 70]) },
		]);

		const entries = await parseZipEntries(zipBuffer);
		expect(entries.has('__MACOSX/._pet.json')).toBe(false);
		expect(entries.has('my-pet/pet.json')).toBe(true);
		expect(entries.get('my-pet/spritesheet.webp')).toEqual(new Uint8Array([82, 73, 70, 70]));
	});

	test('extracts Deflate (method 8) entries when CompressionStream is supported', async () => {
		if (typeof CompressionStream === 'undefined' || typeof DecompressionStream === 'undefined') return;
		const encoder = new TextEncoder();
		const plain = encoder.encode('{"id":"zip-pet","displayName":"ZipPet","spriteVersionNumber":2}');
		const cs = new Blob([plain]).stream().pipeThrough(new CompressionStream('deflate-raw'));
		const compressed = new Uint8Array(await new Response(cs).arrayBuffer());

		const zipBuffer = buildTestZip([
			{ name: 'pet.json', data: plain, method: 8, compressedData: compressed },
		]);
		const entries = await parseZipEntries(zipBuffer);
		const decoded = new TextDecoder().decode(entries.get('pet.json'));
		expect(decoded).toContain('"ZipPet"');
	});

	test('rejects invalid ZIP buffers', async () => {
		await expect(parseZipEntries(new ArrayBuffer(8))).rejects.toThrow(ZipParseError);
	});

	test('rejects empty or unsupported file lists', async () => {
		await expect(parseCodexPetFiles([])).rejects.toThrow(PetImportError);
		const txt = new File(['hello'], 'readme.txt', { type: 'text/plain' });
		await expect(parseCodexPetFiles([txt])).rejects.toThrow(PetImportError);
	});
});

describe('Codex Pet notification speech formatting', () => {
	const mockUser = {
		id: 'u1',
		username: 'alice',
		name: 'Alice',
		host: null,
	} as unknown as Misskey.entities.UserLite;

	const mockNote = {
		id: 'n1',
		text: 'Hello Misskey!',
		cw: null,
		user: mockUser,
		renote: { id: 'n0', text: 'Original note', cw: null, user: mockUser },
	} as unknown as Misskey.entities.Note;

	test('formats major Misskey notification types with matching pet actions and routes', () => {
		const follow = formatNotificationSpeech({
			id: '1',
			createdAt: '2026-01-01T00:00:00Z',
			isRead: false,
			type: 'follow',
			user: mockUser,
			userId: 'u1',
		} as unknown as Misskey.entities.Notification);
		expect(follow.action).toBe('waving');
		expect(follow.to).toBe('/@alice');
		expect(follow.text).toContain('Alice');

		const reaction = formatNotificationSpeech({
			id: '2',
			createdAt: '2026-01-01T00:00:00Z',
			isRead: false,
			type: 'reaction',
			user: mockUser,
			userId: 'u1',
			note: mockNote,
			reaction: '👍',
		} as unknown as Misskey.entities.Notification);
		expect(reaction.action).toBe('jumping');
		expect(reaction.to).toBe('/notes/n1');
		expect(reaction.subtext).toBe('Hello Misskey!');

		const reply = formatNotificationSpeech({
			id: '3',
			createdAt: '2026-01-01T00:00:00Z',
			isRead: false,
			type: 'reply',
			user: mockUser,
			userId: 'u1',
			note: mockNote,
		} as unknown as Misskey.entities.Notification);
		expect(reply.action).toBe('review');
		expect(reply.to).toBe('/notes/n1');

		const mention = formatNotificationSpeech({
			id: '4',
			createdAt: '2026-01-01T00:00:00Z',
			isRead: false,
			type: 'mention',
			user: mockUser,
			userId: 'u1',
			note: mockNote,
		} as unknown as Misskey.entities.Notification);
		expect(mention.action).toBe('review');

		const renote = formatNotificationSpeech({
			id: '5',
			createdAt: '2026-01-01T00:00:00Z',
			isRead: false,
			type: 'renote',
			user: mockUser,
			userId: 'u1',
			note: mockNote,
		} as unknown as Misskey.entities.Notification);
		expect(renote.action).toBe('jumping');

		const quote = formatNotificationSpeech({
			id: '6',
			createdAt: '2026-01-01T00:00:00Z',
			isRead: false,
			type: 'quote',
			user: mockUser,
			userId: 'u1',
			note: mockNote,
		} as unknown as Misskey.entities.Notification);
		expect(quote.action).toBe('review');

		const pollEnded = formatNotificationSpeech({
			id: '7',
			createdAt: '2026-01-01T00:00:00Z',
			isRead: false,
			type: 'pollEnded',
			note: mockNote,
		} as unknown as Misskey.entities.Notification);
		expect(pollEnded.action).toBe('review');

		const schedFailed = formatNotificationSpeech({
			id: '8',
			createdAt: '2026-01-01T00:00:00Z',
			isRead: false,
			type: 'scheduledNotePostFailed',
		} as unknown as Misskey.entities.Notification);
		expect(schedFailed.action).toBe('failed');

		const testNotif = formatNotificationSpeech({
			id: '9',
			createdAt: '2026-01-01T00:00:00Z',
			isRead: false,
			type: 'test',
		} as unknown as Misskey.entities.Notification);
		expect(testNotif.action).toBe('waving');
	});
});

describe('MkCodexPetSprite playback', () => {
	test('advances walking frames for running-right and running-left even with reduced motion, and stops when paused', async () => {
		const drawImageSpy = vi.fn();
		vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
			clearRect: vi.fn(),
			drawImage: drawImageSpy,
			imageSmoothingEnabled: true,
			imageSmoothingQuality: 'high',
		} as unknown as CanvasRenderingContext2D);

		vi.spyOn(window, 'matchMedia').mockReturnValue({
			matches: true,
			media: '(prefers-reduced-motion: reduce)',
			onchange: null,
			addListener: vi.fn(),
			removeListener: vi.fn(),
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(),
		} as unknown as MediaQueryList);

		let nextRafId = 1;
		const pendingRafs = new Map<number, FrameRequestCallback>();
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
			const id = nextRafId++;
			pendingRafs.set(id, cb);
			return id;
		});
		vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id: number) => {
			pendingRafs.delete(id);
		});

		class MockImage {
			public naturalWidth = 1536;
			public naturalHeight = 2288;
			public decoding = 'async';
			public onload: ((ev: Event) => void) | null = null;
			public onerror: ((ev: Event) => void) | null = null;
			private _src = '';

			get src(): string {
				return this._src;
			}

			set src(value: string) {
				this._src = value;
				this.onload?.(new Event('load'));
			}
		}
		vi.stubGlobal('Image', MockImage);

		const stepRaf = (ts: number) => {
			const entries = [...pendingRafs.entries()];
			pendingRafs.clear();
			for (const [, cb] of entries) {
				cb(ts);
			}
		};

		const view = render(MkCodexPetSprite, {
			props: {
				src: '/client-assets/codex-pet/default-pet/spritesheet.webp?v=2',
				spriteVersion: 2,
				rowName: 'running-right',
				paused: false,
			},
		});

		try {
			await nextTick();
			stepRaf(1000);
			stepRaf(1130);
			stepRaf(1260);
			stepRaf(1390);

			const rightCalls = drawImageSpy.mock.calls.map(call => ({
				col: Math.round(Number(call[1]) / 192),
				row: Math.round(Number(call[2]) / 208),
			}));
			expect(rightCalls.every(c => c.row === 1)).toBe(true);
			expect(rightCalls.map(c => c.col)).toEqual(expect.arrayContaining([0, 1, 2, 3]));

			drawImageSpy.mockClear();
			await view.rerender({
				src: '/client-assets/codex-pet/default-pet/spritesheet.webp?v=2',
				spriteVersion: 2,
				rowName: 'running-left',
				paused: false,
			});
			await nextTick();
			stepRaf(2000);
			stepRaf(2130);
			stepRaf(2260);
			stepRaf(2390);

			const leftCalls = drawImageSpy.mock.calls.map(call => ({
				col: Math.round(Number(call[1]) / 192),
				row: Math.round(Number(call[2]) / 208),
			}));
			expect(leftCalls.every(c => c.row === 2)).toBe(true);
			expect(leftCalls.map(c => c.col)).toEqual(expect.arrayContaining([0, 1, 2, 3]));

			drawImageSpy.mockClear();
			await view.rerender({
				src: '/client-assets/codex-pet/default-pet/spritesheet.webp?v=2',
				spriteVersion: 2,
				rowName: 'running-left',
				paused: true,
			});
			await nextTick();
			const pausedCalls = drawImageSpy.mock.calls.map(call => ({
				col: Math.round(Number(call[1]) / 192),
				row: Math.round(Number(call[2]) / 208),
			}));
			expect(pausedCalls.every(c => c.row === 2 && c.col === 0)).toBe(true);
			expect(pendingRafs.size).toBe(0);
		} finally {
			view.unmount();
			cleanup();
			vi.unstubAllGlobals();
			vi.restoreAllMocks();
		}
	});
});
