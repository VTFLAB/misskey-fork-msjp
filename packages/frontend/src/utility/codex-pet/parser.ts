/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type { CodexPetManifest, ParsedPetImport } from './types.js';
import { parseZipEntries } from './zip-reader.js';

export class PetImportError extends Error {
	readonly code:
		| 'NO_FILES'
		| 'INVALID_MANIFEST'
		| 'SPRITE_NOT_FOUND'
		| 'UNSUPPORTED_FILE'
		| 'INVALID_DIMENSIONS'
		| 'IMAGE_LOAD_FAILED';

	constructor(
		code:
			| 'NO_FILES'
			| 'INVALID_MANIFEST'
			| 'SPRITE_NOT_FOUND'
			| 'UNSUPPORTED_FILE'
			| 'INVALID_DIMENSIONS'
			| 'IMAGE_LOAD_FAILED',
		message: string,
	) {
		super(message);
		this.code = code;
	}
}

export function detectSpriteVersionFromSize(width: number, height: number): 1 | 2 {
	if (width <= 0 || height <= 0) return 1;
	const ratio = height / width;
	// v1 standard is 9/8 (1.125) or 1872/1536 (1.21875); v2 standard is 11/8 (1.375) or 2288/1536 (1.48958)
	return ratio >= 1.35 ? 2 : 1;
}

export function validateSpriteDimensions(width: number, height: number): void {
	if (!Number.isFinite(width) || !Number.isFinite(height) || width < 64 || height < 64) {
		throw new PetImportError('INVALID_DIMENSIONS', `Spritesheet dimensions too small: ${width}x${height}`);
	}
	const ratio = height / width;
	if (ratio < 0.45 || ratio > 2.2) {
		throw new PetImportError('INVALID_DIMENSIONS', `Unexpected spritesheet aspect ratio: ${width}x${height}`);
	}
}

export function parseManifestJson(raw: string): CodexPetManifest {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		throw new PetImportError('INVALID_MANIFEST', 'pet.json is not valid JSON');
	}

	if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) {
		throw new PetImportError('INVALID_MANIFEST', 'pet.json must be a JSON object');
	}

	const obj = parsed as Record<string, unknown>;
	const rawId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : 'custom-pet';
	const displayName = typeof obj.displayName === 'string' && obj.displayName.trim()
		? obj.displayName.trim().slice(0, 64)
		: rawId.slice(0, 64);
	const description = typeof obj.description === 'string'
		? obj.description.trim().slice(0, 240)
		: '';
	const spriteVersionNumber: 1 | 2 = obj.spriteVersionNumber === 2 ? 2 : 1;
	const spritesheetPath = typeof obj.spritesheetPath === 'string' && obj.spritesheetPath.trim()
		? obj.spritesheetPath.trim()
		: 'spritesheet.webp';

	return {
		id: rawId,
		displayName,
		description,
		spriteVersionNumber,
		spritesheetPath,
	};
}

function guessMimeType(filename: string): string {
	const lower = filename.toLowerCase();
	if (lower.endsWith('.webp')) return 'image/webp';
	if (lower.endsWith('.png')) return 'image/png';
	if (lower.endsWith('.gif')) return 'image/gif';
	if (lower.endsWith('.avif')) return 'image/avif';
	return 'application/octet-stream';
}

function isImageFilename(filename: string): boolean {
	return /\.(webp|png|avif|gif)$/i.test(filename);
}

function stripExtension(filename: string): string {
	const base = filename.split('/').pop() ?? filename;
	return base.replace(/\.[^.]+$/, '') || 'Custom Pet';
}

function findMatchingEntryPath(paths: Iterable<string>, targetPath: string): string | null {
	const normalizedTarget = targetPath.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, '').toLowerCase();
	const targetBasename = normalizedTarget.split('/').pop() ?? normalizedTarget;

	let exactMatch: string | null = null;
	let suffixMatch: string | null = null;
	let basenameMatch: string | null = null;

	for (const candidate of paths) {
		const lower = candidate.toLowerCase();
		if (lower === normalizedTarget) {
			exactMatch = candidate;
			break;
		}
		if (!suffixMatch && lower.endsWith('/' + normalizedTarget)) {
			suffixMatch = candidate;
		}
		const base = lower.split('/').pop() ?? lower;
		if (!basenameMatch && base === targetBasename) {
			basenameMatch = candidate;
		}
	}

	return exactMatch ?? suffixMatch ?? basenameMatch;
}

export async function inspectImageBlob(blob: Blob): Promise<{ width: number; height: number }> {
	if (typeof createImageBitmap === 'function') {
		try {
			const bitmap = await createImageBitmap(blob);
			const size = { width: bitmap.width, height: bitmap.height };
			bitmap.close();
			return size;
		} catch {
			// Fall back to HTMLImageElement below
		}
	}

	if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
		throw new PetImportError('IMAGE_LOAD_FAILED', 'Cannot decode image in this environment');
	}

	return await new Promise((resolve, reject) => {
		const objectUrl = URL.createObjectURL(blob);
		const img = new Image();
		img.onload = () => {
			URL.revokeObjectURL(objectUrl);
			resolve({ width: img.naturalWidth, height: img.naturalHeight });
		};
		img.onerror = () => {
			URL.revokeObjectURL(objectUrl);
			reject(new PetImportError('IMAGE_LOAD_FAILED', 'Failed to decode spritesheet image'));
		};
		img.src = objectUrl;
	});
}

async function resolveFromNamedEntries(
	entries: Map<string, Blob>,
): Promise<ParsedPetImport> {
	const paths = Array.from(entries.keys());
	const manifestPath = findMatchingEntryPath(paths, 'pet.json');

	let manifest: CodexPetManifest | null = null;
	if (manifestPath) {
		const manifestBlob = entries.get(manifestPath);
		if (manifestBlob) {
			manifest = parseManifestJson(await manifestBlob.text());
		}
	}

	let spritePath: string | null = null;
	if (manifest) {
		const manifestDir = manifestPath?.includes('/') ? manifestPath.slice(0, manifestPath.lastIndexOf('/') + 1) : '';
		const relativeCandidate = (manifestDir + manifest.spritesheetPath).replace(/^\.\//, '');
		spritePath = findMatchingEntryPath(paths, relativeCandidate) ?? findMatchingEntryPath(paths, manifest.spritesheetPath);
	}

	if (!spritePath) {
		spritePath = paths.find(p => isImageFilename(p)) ?? null;
	}

	if (!spritePath) {
		throw new PetImportError('SPRITE_NOT_FOUND', 'No spritesheet image found in imported files');
	}

	const spriteBlob = entries.get(spritePath)!;
	const { width, height } = await inspectImageBlob(spriteBlob);
	validateSpriteDimensions(width, height);

	const detectedVersion = detectSpriteVersionFromSize(width, height);
	const spriteVersionNumber = manifest
		? (detectedVersion === 2 && manifest.spriteVersionNumber === 1 ? 2 : manifest.spriteVersionNumber)
		: detectedVersion;

	return {
		displayName: manifest?.displayName ?? stripExtension(spritePath),
		description: manifest?.description ?? '',
		spriteVersionNumber,
		spriteBlob,
		filename: spritePath.split('/').pop() ?? 'spritesheet.webp',
		width,
		height,
		manifestFound: manifest != null,
		versionOverriddenByDimensions: manifest != null && spriteVersionNumber !== manifest.spriteVersionNumber,
	};
}

export async function parseCodexPetFiles(files: File[]): Promise<ParsedPetImport> {
	if (files.length === 0) {
		throw new PetImportError('NO_FILES', 'No files provided');
	}

	if (files.length === 1 && files[0].name.toLowerCase().endsWith('.zip')) {
		const buffer = await files[0].arrayBuffer();
		const rawEntries = await parseZipEntries(buffer);
		const blobMap = new Map<string, Blob>();
		for (const [entryPath, data] of rawEntries.entries()) {
			const copy = new Uint8Array(data.byteLength);
			copy.set(data);
			blobMap.set(entryPath, new Blob([copy.buffer], { type: guessMimeType(entryPath) }));
		}
		return await resolveFromNamedEntries(blobMap);
	}

	const entryMap = new Map<string, Blob>();
	for (const file of files) {
		const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
		const key = relPath && relPath.trim() ? relPath : file.name;
		if (key.toLowerCase().endsWith('.json') || isImageFilename(key)) {
			entryMap.set(key, file);
		}
	}

	if (entryMap.size === 0) {
		throw new PetImportError('UNSUPPORTED_FILE', 'Unsupported file type; provide a .zip, pet.json, or spritesheet image');
	}

	return await resolveFromNamedEntries(entryMap);
}
