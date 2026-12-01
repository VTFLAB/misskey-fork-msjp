<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialogEl"
	:width="760"
	:height="560"
	:withOkButton="false"
	@close="close"
	@closed="emit('closed')"
>
	<template #header><i class="ti ti-folders"></i> {{ i18n.ts._emojiMaker.projectsTitle }}</template>

	<div class="_spacer _gaps_s" style="--MI_SPACER-w: 720px;">
		<div :class="$style.topActions">
			<input ref="importInputEl" type="file" accept="application/json,.json" :class="$style.hiddenInput" @change="onImportFile"/>
			<MkButton small @click="importInputEl?.click()">
				<i class="ti ti-file-import"></i> {{ i18n.ts._emojiMaker.projectImportJson }}
			</MkButton>
		</div>

		<MkInfo v-if="projects.length === 0">{{ i18n.ts._emojiMaker.projectEmpty }}</MkInfo>

		<div v-else :class="$style.grid">
			<div v-for="proj in projects" :key="proj.id" class="_panel" :class="$style.card">
				<div :class="$style.thumbWrap">
					<img v-if="proj.thumbnailDataUrl" :src="proj.thumbnailDataUrl" :alt="proj.name" :class="$style.thumb"/>
					<i v-else class="ti ti-photo" :class="$style.thumbPlaceholder"></i>
				</div>
				<div :class="$style.meta">
					<div :class="$style.name">{{ proj.name }}</div>
					<div :class="$style.sub">
						<span>{{ modeLabel(proj.mode) }}</span>
						<span v-if="proj.layers"> / {{ proj.layers.length }} layers</span>
						<span> / <MkTime :time="new Date(proj.updatedAt)"/></span>
					</div>
				</div>
				<div :class="$style.actions">
					<MkButton small primary @click="load(proj)">{{ i18n.ts._emojiMaker.projectLoad }}</MkButton>
					<MkButton small @click="duplicate(proj)"><i class="ti ti-copy"></i> {{ i18n.ts._emojiMaker.projectDuplicate }}</MkButton>
					<MkButton small @click="exportJson(proj)"><i class="ti ti-download"></i> {{ i18n.ts._emojiMaker.projectExportJson }}</MkButton>
					<MkButton small danger @click="remove(proj)"><i class="ti ti-trash"></i></MkButton>
				</div>
			</div>
		</div>
	</div>
</MkModalWindow>
</template>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef } from 'vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkButton from '@/components/MkButton.vue';
import MkInfo from '@/components/MkInfo.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import {
	deleteProject,
	duplicateProject,
	exportProjectJson,
	importProjectJson,
	listProjects,
} from '@/utility/emoji-maker/project-store.js';
import type { EmojiMakerMode, SavedEmojiProject } from '@/utility/emoji-maker/types.js';

const emit = defineEmits<{
	(ev: 'load', project: SavedEmojiProject): void;
	(ev: 'closed'): void;
}>();

const dialogEl = useTemplateRef('dialogEl');
const importInputEl = useTemplateRef('importInputEl');
const projects = ref<SavedEmojiProject[]>([]);

function close() {
	dialogEl.value?.close();
}

function modeLabel(mode: EmojiMakerMode): string {
	switch (mode) {
		case 'text': return i18n.ts._emojiMaker.modeText;
		case 'image': return i18n.ts._emojiMaker.modeImage;
		case 'parts': return i18n.ts._emojiMaker.modeParts;
		case 'draw': return i18n.ts._emojiMaker.modeDraw;
	}
}

async function reload() {
	projects.value = await listProjects();
}

function load(proj: SavedEmojiProject) {
	emit('load', proj);
	close();
}

async function duplicate(proj: SavedEmojiProject) {
	const copy = await duplicateProject(proj.id);
	if (copy) {
		await reload();
		emit('load', copy);
		close();
	}
}

function exportJson(proj: SavedEmojiProject) {
	const blob = exportProjectJson(proj);
	const url = URL.createObjectURL(blob);
	const a = window.document.createElement('a');
	a.href = url;
	a.download = `${proj.name || 'emoji-project'}.json`;
	a.click();
	window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function remove(proj: SavedEmojiProject) {
	const { canceled } = await os.confirm({
		type: 'warning',
		text: i18n.tsx._emojiMaker.projectConfirmDelete({ name: proj.name }),
	});
	if (canceled) return;
	await deleteProject(proj.id);
	await reload();
}

async function onImportFile(ev: Event) {
	const input = ev.target as HTMLInputElement;
	const file = input.files?.[0];
	input.value = '';
	if (!file) return;
	try {
		await importProjectJson(file);
		await reload();
	} catch (err) {
		os.alert({
			type: 'error',
			text: err instanceof Error ? err.message : String(err),
		});
	}
}

onMounted(() => {
	reload();
});
</script>

<style lang="scss" module>
.topActions {
	display: flex;
	justify-content: flex-end;
}

.hiddenInput {
	display: none;
}

.grid {
	display: flex;
	flex-direction: column;
	gap: 10px;
}

.card {
	display: flex;
	align-items: center;
	gap: 12px;
	padding: 10px 12px;
	flex-wrap: wrap;
}

.thumbWrap {
	width: 56px;
	height: 56px;
	border-radius: 8px;
	background: var(--MI_THEME-bg);
	display: grid;
	place-items: center;
	overflow: hidden;
	flex-shrink: 0;
}

.thumb {
	width: 100%;
	height: 100%;
	object-fit: contain;
}

.thumbPlaceholder {
	font-size: 24px;
	opacity: 0.5;
}

.meta {
	flex: 1;
	min-width: 160px;
}

.name {
	font-weight: 700;
}

.sub {
	font-size: 0.8em;
	opacity: 0.72;
}

.actions {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}
</style>
