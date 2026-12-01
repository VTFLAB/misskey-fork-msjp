/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { createStore, del, entries, get, set } from 'idb-keyval';
import type { SavedEmojiProject } from './types.js';

const projectStore = createStore('msjp-emoji-maker', 'projects');

export async function listProjects(): Promise<SavedEmojiProject[]> {
	const items = await entries<string, SavedEmojiProject>(projectStore);
	return items
		.map(([, val]) => val)
		.filter((v): v is SavedEmojiProject => Boolean(v && v.id))
		.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string): Promise<SavedEmojiProject | undefined> {
	return await get<SavedEmojiProject>(id, projectStore);
}

export async function saveProject(project: SavedEmojiProject): Promise<SavedEmojiProject> {
	const cloned: SavedEmojiProject = JSON.parse(JSON.stringify(project));
	cloned.updatedAt = Date.now();
	await set(cloned.id, cloned, projectStore);
	return cloned;
}

export async function duplicateProject(id: string, newName?: string): Promise<SavedEmojiProject | null> {
	const src = await getProject(id);
	if (!src) return null;
	const copy: SavedEmojiProject = JSON.parse(JSON.stringify(src));
	copy.id = `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
	copy.name = newName?.trim() ? newName.trim() : `${src.name} (複製)`;
	copy.updatedAt = Date.now();
	await set(copy.id, copy, projectStore);
	return copy;
}

export async function deleteProject(id: string): Promise<void> {
	await del(id, projectStore);
}

export function exportProjectJson(project: SavedEmojiProject): Blob {
	const json = JSON.stringify(project, null, 2);
	return new Blob([json], { type: 'application/json' });
}

export async function importProjectJson(file: File): Promise<SavedEmojiProject> {
	const text = await file.text();
	const parsed = JSON.parse(text) as Partial<SavedEmojiProject>;
	if (!parsed || typeof parsed !== 'object' || !parsed.mode || !parsed.animation || !parsed.effects) {
		throw new Error('Invalid project file');
	}
	const imported: SavedEmojiProject = {
		...parsed,
		id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
		name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : 'インポートした作品',
		updatedAt: Date.now(),
		thumbnailDataUrl: typeof parsed.thumbnailDataUrl === 'string' ? parsed.thumbnailDataUrl : '',
		exportSize: parsed.exportSize === 256 ? 256 : 128,
	} as SavedEmojiProject;
	return await saveProject(imported);
}
