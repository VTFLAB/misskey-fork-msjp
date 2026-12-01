/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { computed, reactive } from 'vue';
import type * as Misskey from 'misskey-js';
import { $i } from '@/i.js';
import { miLocalStorage } from '@/local-storage.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { uploadFile } from '@/utility/drive.js';
import { genId } from '@/utility/id.js';
import {
	BUILTIN_PET_ID,
	BUILTIN_PETS,
	DEFAULT_CODEX_PET_SETTINGS,
	DIORAMA_THEMES,
} from './types.js';
import type {
	CodexPetSettings,
	DioramaThemeId,
	PetRowName,
	PetSpeechEvent,
	StoredCodexPet,
} from './types.js';

const REGISTRY_SCOPE = ['client', 'codexPet'];
const SETTINGS_KEY = 'settings';
const PETS_KEY = 'pets';
const DRIVE_FOLDER_NAME = 'CodexPets';

const VALID_DIORAMA_IDS = new Set<string>(DIORAMA_THEMES.map(t => t.id));

export const codexPetState = reactive({
	loaded: false,
	syncing: false,
	settings: { ...DEFAULT_CODEX_PET_SETTINGS } as CodexPetSettings,
	customPets: [] as StoredCodexPet[],
	transientAction: null as PetRowName | null,
	transientUntil: 0,
	currentSpeech: null as PetSpeechEvent | null,
	streamDisconnected: false,
	hasUnreadNotification: false,
});

export const allCodexPets = computed<StoredCodexPet[]>(() => [
	...BUILTIN_PETS,
	...codexPetState.customPets,
]);

export const activeCodexPet = computed<StoredCodexPet>(() => {
	return allCodexPets.value.find(p => p.id === codexPetState.settings.activePetId) ?? BUILTIN_PETS[0];
});

let writeChain: Promise<unknown> = Promise.resolve();

function serialize<T>(fn: () => Promise<T>): Promise<T> {
	const run = writeChain.then(fn, fn);
	writeChain = run.catch(() => undefined);
	return run;
}

async function registryGet<T>(key: string): Promise<T | null> {
	try {
		return await misskeyApi('i/registry/get', { scope: REGISTRY_SCOPE, key }) as T;
	} catch (err) {
		if (err != null && typeof err === 'object' && 'code' in err && err.code === 'NO_SUCH_KEY') return null;
		throw err;
	}
}

async function registrySet(key: string, value: unknown): Promise<void> {
	await misskeyApi('i/registry/set', { scope: REGISTRY_SCOPE, key, value });
}

function clamp(val: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, val));
}

function sanitizeSettings(raw: unknown): CodexPetSettings {
	if (raw == null || typeof raw !== 'object') {
		return { ...DEFAULT_CODEX_PET_SETTINGS };
	}
	const src = raw as Partial<CodexPetSettings>;
	return {
		floatingEnabled: typeof src.floatingEnabled === 'boolean' ? src.floatingEnabled : DEFAULT_CODEX_PET_SETTINGS.floatingEnabled,
		activePetId: typeof src.activePetId === 'string' && src.activePetId.trim() ? src.activePetId : DEFAULT_CODEX_PET_SETTINGS.activePetId,
		scale: typeof src.scale === 'number' && Number.isFinite(src.scale) ? clamp(src.scale, 0.5, 1.5) : DEFAULT_CODEX_PET_SETTINGS.scale,
		wanderEnabled: typeof src.wanderEnabled === 'boolean' ? src.wanderEnabled : DEFAULT_CODEX_PET_SETTINGS.wanderEnabled,
		lookAtCursor: typeof src.lookAtCursor === 'boolean' ? src.lookAtCursor : DEFAULT_CODEX_PET_SETTINGS.lookAtCursor,
		reactToMisskeyEvents: typeof src.reactToMisskeyEvents === 'boolean' ? src.reactToMisskeyEvents : DEFAULT_CODEX_PET_SETTINGS.reactToMisskeyEvents,
		speechBubbleEnabled: typeof src.speechBubbleEnabled === 'boolean' ? src.speechBubbleEnabled : DEFAULT_CODEX_PET_SETTINGS.speechBubbleEnabled,
		floatingAnchorX: typeof src.floatingAnchorX === 'number' && Number.isFinite(src.floatingAnchorX) ? clamp(src.floatingAnchorX, 0.04, 0.96) : DEFAULT_CODEX_PET_SETTINGS.floatingAnchorX,
		floatingAnchorY: typeof src.floatingAnchorY === 'number' && Number.isFinite(src.floatingAnchorY) ? clamp(src.floatingAnchorY, 0.12, 0.96) : DEFAULT_CODEX_PET_SETTINGS.floatingAnchorY,
		widgetDefaultDiorama: typeof src.widgetDefaultDiorama === 'string' && VALID_DIORAMA_IDS.has(src.widgetDefaultDiorama)
			? src.widgetDefaultDiorama as DioramaThemeId
			: DEFAULT_CODEX_PET_SETTINGS.widgetDefaultDiorama,
	};
}

function sanitizeCustomPets(raw: unknown): StoredCodexPet[] {
	if (!Array.isArray(raw)) return [];
	const out: StoredCodexPet[] = [];
	for (const item of raw) {
		if (item == null || typeof item !== 'object') continue;
		const rec = item as Partial<StoredCodexPet>;
		if (typeof rec.id !== 'string' || !rec.id || rec.id === BUILTIN_PET_ID) continue;
		if (typeof rec.displayName !== 'string' || typeof rec.spriteUrl !== 'string' || !rec.spriteUrl) continue;
		out.push({
			id: rec.id,
			displayName: rec.displayName.slice(0, 64),
			description: typeof rec.description === 'string' ? rec.description.slice(0, 240) : '',
			spriteVersionNumber: rec.spriteVersionNumber === 2 ? 2 : 1,
			spriteUrl: rec.spriteUrl,
			driveFileId: typeof rec.driveFileId === 'string' ? rec.driveFileId : null,
			width: typeof rec.width === 'number' && rec.width > 0 ? rec.width : 1536,
			height: typeof rec.height === 'number' && rec.height > 0 ? rec.height : (rec.spriteVersionNumber === 2 ? 2288 : 1872),
			builtin: false,
			createdAt: typeof rec.createdAt === 'number' ? rec.createdAt : Date.now(),
		});
	}
	return out;
}

function saveLocalCache(): void {
	try {
		miLocalStorage.setItemAsJson('codexPet', {
			settings: codexPetState.settings,
			customPets: codexPetState.customPets,
		});
	} catch {
		// Ignore localStorage quota/availability errors
	}
}

function loadLocalCache(): void {
	try {
		const cached = miLocalStorage.getItemAsJson('codexPet');
		if (cached && typeof cached === 'object') {
			if ('settings' in cached) {
				codexPetState.settings = sanitizeSettings(cached.settings);
			}
			if ('customPets' in cached) {
				codexPetState.customPets = sanitizeCustomPets(cached.customPets);
			}
		}
	} catch {
		// Ignore corrupted local cache
	}
}

let initPromise: Promise<void> | null = null;

export function initCodexPetStore(forceRefresh = false): Promise<void> {
	if (!codexPetState.loaded) {
		loadLocalCache();
	}
	if ($i == null) {
		codexPetState.loaded = true;
		return Promise.resolve();
	}
	if (initPromise && !forceRefresh) return initPromise;

	initPromise = serialize(async () => {
		codexPetState.syncing = true;
		try {
			const [remoteSettings, remotePets] = await Promise.all([
				registryGet<unknown>(SETTINGS_KEY),
				registryGet<unknown>(PETS_KEY),
			]);
			if (remoteSettings != null) {
				codexPetState.settings = sanitizeSettings(remoteSettings);
			}
			if (remotePets != null) {
				codexPetState.customPets = sanitizeCustomPets(remotePets);
			}
			codexPetState.loaded = true;
			saveLocalCache();
		} catch {
			codexPetState.loaded = true;
		} finally {
			codexPetState.syncing = false;
		}
	});

	return initPromise;
}

export async function updateCodexPetSettings(patch: Partial<CodexPetSettings>): Promise<void> {
	const next = sanitizeSettings({ ...codexPetState.settings, ...patch });
	codexPetState.settings = next;
	saveLocalCache();

	if ($i == null) return;
	await serialize(async () => {
		const latest = sanitizeSettings(await registryGet<unknown>(SETTINGS_KEY) ?? next);
		const merged = sanitizeSettings({ ...latest, ...patch });
		await registrySet(SETTINGS_KEY, merged);
		codexPetState.settings = merged;
		saveLocalCache();
	});
}

export async function ensureCodexPetDriveFolder(): Promise<string | null> {
	if ($i == null) return null;
	try {
		const existing = await misskeyApi('drive/folders/find', {
			name: DRIVE_FOLDER_NAME,
			parentId: null,
		});
		if (existing.length > 0) {
			return existing[0].id;
		}
		const created = await misskeyApi('drive/folders/create', {
			name: DRIVE_FOLDER_NAME,
			parentId: null,
		});
		return created.id;
	} catch {
		return null;
	}
}

export async function importAndSaveCustomPet(input: {
	displayName: string;
	description: string;
	spriteVersionNumber: 1 | 2;
	spriteBlob: Blob;
	filename: string;
	width: number;
	height: number;
}): Promise<StoredCodexPet> {
	if ($i == null) {
		throw new Error('Authentication required');
	}

	const folderId = await ensureCodexPetDriveFolder();
	const safeFilename = input.filename.replace(/[^\w.-]+/g, '_') || 'spritesheet.webp';
	const { filePromise } = uploadFile(input.spriteBlob, {
		name: `${Date.now()}-${safeFilename}`,
		folderId,
		caption: `Codex Pet v${input.spriteVersionNumber}: ${input.displayName}`,
	});
	const driveFile = await filePromise;

	return await registerDriveFileAsPet(driveFile, {
		displayName: input.displayName,
		description: input.description,
		spriteVersionNumber: input.spriteVersionNumber,
		width: input.width,
		height: input.height,
	});
}

export async function registerDriveFileAsPet(
	file: Misskey.entities.DriveFile,
	meta: {
		displayName: string;
		description: string;
		spriteVersionNumber: 1 | 2;
		width: number;
		height: number;
	},
): Promise<StoredCodexPet> {
	if ($i == null) {
		throw new Error('Authentication required');
	}

	const newPet: StoredCodexPet = {
		id: `custom:${genId()}`,
		displayName: meta.displayName.trim().slice(0, 64) || file.name.slice(0, 64),
		description: meta.description.trim().slice(0, 240),
		spriteVersionNumber: meta.spriteVersionNumber,
		spriteUrl: file.url,
		driveFileId: file.id,
		width: meta.width,
		height: meta.height,
		builtin: false,
		createdAt: Date.now(),
	};

	await serialize(async () => {
		const current = sanitizeCustomPets(await registryGet<unknown>(PETS_KEY));
		const next = [...current, newPet];
		await registrySet(PETS_KEY, next);
		codexPetState.customPets = next;
		saveLocalCache();
	});

	return newPet;
}

export async function deleteCustomPet(
	id: string,
	options: { deleteDriveFile?: boolean } = {},
): Promise<void> {
	if (id === BUILTIN_PET_ID) return;
	const target = codexPetState.customPets.find(p => p.id === id);

	await serialize(async () => {
		if ($i != null) {
			const current = sanitizeCustomPets(await registryGet<unknown>(PETS_KEY));
			const next = current.filter(p => p.id !== id);
			await registrySet(PETS_KEY, next);
			codexPetState.customPets = next;
		} else {
			codexPetState.customPets = codexPetState.customPets.filter(p => p.id !== id);
		}

		if (codexPetState.settings.activePetId === id) {
			const nextSettings = sanitizeSettings({
				...codexPetState.settings,
				activePetId: BUILTIN_PET_ID,
			});
			if ($i != null) {
				await registrySet(SETTINGS_KEY, nextSettings);
			}
			codexPetState.settings = nextSettings;
		}
		saveLocalCache();
	});

	if (options.deleteDriveFile && target?.driveFileId && $i != null) {
		try {
			await misskeyApi('drive/files/delete', { fileId: target.driveFileId });
		} catch {
			// Ignore if already deleted on Drive
		}
	}
}

export async function refreshDrivePetUrl(pet: StoredCodexPet): Promise<string | null> {
	if (!pet.driveFileId || $i == null) return null;
	try {
		const file = await misskeyApi('drive/files/show', { fileId: pet.driveFileId });
		if (!file?.url || file.url === pet.spriteUrl) return file?.url ?? null;

		await serialize(async () => {
			const current = sanitizeCustomPets(await registryGet<unknown>(PETS_KEY));
			const next = current.map(p => (p.id === pet.id ? { ...p, spriteUrl: file.url } : p));
			await registrySet(PETS_KEY, next);
			codexPetState.customPets = next;
			saveLocalCache();
		});
		return file.url;
	} catch {
		return null;
	}
}
