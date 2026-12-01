/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export const SPRITE_COLS = 8;
export const SPRITE_ROWS_V1 = 9;
export const SPRITE_ROWS_V2 = 11;
export const CANONICAL_CELL_WIDTH = 192;
export const CANONICAL_CELL_HEIGHT = 208;
export const LOOK_DIRECTIONS_COUNT = 16;
export const LOOK_DEADZONE_RADIUS_PX = 24;

export const BUILTIN_PET_ID = 'builtin:misskey';
export const CODEX_PET_ASSET_VERSION = '2';

export type PetRowName =
	| 'idle'
	| 'running-right'
	| 'running-left'
	| 'waving'
	| 'jumping'
	| 'failed'
	| 'waiting'
	| 'running'
	| 'review';

export const PET_ROW_NAMES: readonly PetRowName[] = [
	'idle',
	'running-right',
	'running-left',
	'waving',
	'jumping',
	'failed',
	'waiting',
	'running',
	'review',
] as const;

export const PET_ROW_INDEX: Readonly<Record<PetRowName, number>> = {
	idle: 0,
	'running-right': 1,
	'running-left': 2,
	waving: 3,
	jumping: 4,
	failed: 5,
	waiting: 6,
	running: 7,
	review: 8,
};

export const PET_ROW_DEFAULT_FPS: Readonly<Record<PetRowName, number>> = {
	idle: 5,
	'running-right': 10,
	'running-left': 10,
	waving: 8,
	jumping: 10,
	failed: 8,
	waiting: 4,
	running: 9,
	review: 6,
};

export const PET_ROW_FRAME_COUNTS: Readonly<Record<PetRowName, number>> = {
	idle: 6,
	'running-right': 8,
	'running-left': 8,
	waving: 4,
	jumping: 5,
	failed: 8,
	waiting: 6,
	running: 6,
	review: 6,
};

export const PET_ROW_FRAME_DURATIONS_MS: Readonly<Record<PetRowName, readonly number[]>> = {
	idle: [280, 110, 110, 140, 140, 320],
	'running-right': [120, 120, 120, 120, 120, 120, 120, 220],
	'running-left': [120, 120, 120, 120, 120, 120, 120, 220],
	waving: [140, 140, 140, 280],
	jumping: [140, 140, 140, 140, 280],
	failed: [140, 140, 140, 140, 140, 140, 140, 240],
	waiting: [150, 150, 150, 150, 150, 260],
	running: [120, 120, 120, 120, 120, 220],
	review: [150, 150, 150, 150, 150, 280],
};

export interface CodexPetManifest {
	id: string;
	displayName: string;
	description: string;
	spriteVersionNumber: 1 | 2;
	spritesheetPath: string;
}

export interface StoredCodexPet {
	id: string;
	displayName: string;
	description: string;
	spriteVersionNumber: 1 | 2;
	spriteUrl: string;
	driveFileId: string | null;
	width: number;
	height: number;
	builtin: boolean;
	createdAt: number;
}

export type DioramaThemeId =
	| 'meadow'
	| 'cozy-room'
	| 'starry-terrace'
	| 'sakura-veranda'
	| 'cafe'
	| 'minimal';

export interface DioramaThemeDef {
	id: DioramaThemeId;
	backgroundUrl: string | null;
	groundRatio: number;
}

export interface CodexPetSettings {
	floatingEnabled: boolean;
	activePetId: string;
	scale: number;
	wanderEnabled: boolean;
	lookAtCursor: boolean;
	reactToMisskeyEvents: boolean;
	speechBubbleEnabled: boolean;
	floatingAnchorX: number;
	floatingAnchorY: number;
	widgetDefaultDiorama: DioramaThemeId;
}

export interface PetSpeechEvent {
	id: string;
	text: string;
	subtext?: string | null;
	iconClass?: string | null;
	to?: string | null;
	action: PetRowName;
	durationMs: number;
}

export interface ParsedPetImport {
	displayName: string;
	description: string;
	spriteVersionNumber: 1 | 2;
	spriteBlob: Blob;
	filename: string;
	width: number;
	height: number;
	manifestFound: boolean;
	versionOverriddenByDimensions: boolean;
}

export const BUILTIN_PETS: readonly StoredCodexPet[] = [
	{
		id: BUILTIN_PET_ID,
		displayName: 'ミスキー',
		description: 'ミント色の髪とライムのパーカーが目印の、Misskeyをイメージしたミニキャラ。',
		spriteVersionNumber: 2,
		spriteUrl: `/client-assets/codex-pet/default-pet/spritesheet.webp?v=${CODEX_PET_ASSET_VERSION}`,
		driveFileId: null,
		width: SPRITE_COLS * CANONICAL_CELL_WIDTH,
		height: SPRITE_ROWS_V2 * CANONICAL_CELL_HEIGHT,
		builtin: true,
		createdAt: 0,
	},
] as const;

export const DIORAMA_THEMES: readonly DioramaThemeDef[] = [
	{
		id: 'meadow',
		backgroundUrl: `/client-assets/codex-pet/diorama/meadow.webp?v=${CODEX_PET_ASSET_VERSION}`,
		groundRatio: 0.12,
	},
	{
		id: 'cozy-room',
		backgroundUrl: `/client-assets/codex-pet/diorama/cozy-room.webp?v=${CODEX_PET_ASSET_VERSION}`,
		groundRatio: 0.12,
	},
	{
		id: 'starry-terrace',
		backgroundUrl: `/client-assets/codex-pet/diorama/starry-terrace.webp?v=${CODEX_PET_ASSET_VERSION}`,
		groundRatio: 0.12,
	},
	{
		id: 'sakura-veranda',
		backgroundUrl: `/client-assets/codex-pet/diorama/sakura-veranda.webp?v=${CODEX_PET_ASSET_VERSION}`,
		groundRatio: 0.12,
	},
	{
		id: 'cafe',
		backgroundUrl: `/client-assets/codex-pet/diorama/cafe.webp?v=${CODEX_PET_ASSET_VERSION}`,
		groundRatio: 0.12,
	},
	{
		id: 'minimal',
		backgroundUrl: null,
		groundRatio: 0.1,
	},
] as const;

export const DEFAULT_CODEX_PET_SETTINGS: CodexPetSettings = {
	floatingEnabled: false,
	activePetId: BUILTIN_PET_ID,
	scale: 0.75,
	wanderEnabled: true,
	lookAtCursor: true,
	reactToMisskeyEvents: true,
	speechBubbleEnabled: true,
	floatingAnchorX: 0.88,
	floatingAnchorY: 0.9,
	widgetDefaultDiorama: 'meadow',
};
