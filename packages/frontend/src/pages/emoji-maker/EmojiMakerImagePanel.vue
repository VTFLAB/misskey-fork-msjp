<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<div
		:class="[$style.dropzone, { [$style.dragging]: dragging }]"
		@dragover.prevent="dragging = true"
		@dragleave.prevent="dragging = false"
		@drop.prevent="onDrop"
		@paste="onPaste"
	>
		<input
			ref="fileInputEl"
			type="file"
			accept="image/*"
			:class="$style.hiddenInput"
			@change="onFileChange"
		/>
		<i class="ti ti-photo-up" :class="$style.dropIcon"></i>
		<div :class="$style.dropHint">{{ i18n.ts._emojiMaker.imageDropHint }}</div>
		<div class="_buttonsCenter">
			<MkButton primary small rounded @click="fileInputEl?.click()">
				<i class="ti ti-upload"></i> {{ i18n.ts._emojiMaker.selectImage }}
			</MkButton>
			<MkButton v-if="studioAvailable" small rounded @click="openMediaStudio">
				<i class="ti ti-adjustments"></i> {{ i18n.ts._emojiMaker.openMediaStudio }}
			</MkButton>
		</div>
	</div>

	<div :class="$style.grid2">
		<MkSelect v-model="model.fit" :items="fitItems">
			<template #label>{{ i18n.ts._emojiMaker.imageFit }}</template>
		</MkSelect>
		<MkRange v-model="model.scale" :min="0.25" :max="3" :step="0.05">
			<template #label>{{ i18n.ts._emojiMaker.scale }}</template>
		</MkRange>
	</div>

	<div :class="$style.grid2">
		<MkRange v-model="model.offsetX" :min="-128" :max="128" :step="2">
			<template #label>{{ i18n.ts._emojiMaker.offsetX }}</template>
		</MkRange>
		<MkRange v-model="model.offsetY" :min="-128" :max="128" :step="2">
			<template #label>{{ i18n.ts._emojiMaker.offsetY }}</template>
		</MkRange>
	</div>

	<MkRange v-model="model.rotation" :min="-180" :max="180" :step="5">
		<template #label>{{ i18n.ts._emojiMaker.rotation }}</template>
	</MkRange>

	<div class="_buttons">
		<MkSwitch v-model="model.flipX">
			<template #label>{{ i18n.ts._emojiMaker.flipX }}</template>
		</MkSwitch>
		<MkSwitch v-model="model.flipY">
			<template #label>{{ i18n.ts._emojiMaker.flipY }}</template>
		</MkSwitch>
		<MkSwitch v-model="model.autoTrim">
			<template #label>{{ i18n.ts._emojiMaker.autoTrim }}</template>
		</MkSwitch>
	</div>

	<MkFolder>
		<template #icon><i class="ti ti-eraser"></i></template>
		<template #label>{{ i18n.ts._emojiMaker.chromaKey }}</template>
		<div class="_gaps_s">
			<MkSwitch v-model="model.chromaKeyEnabled">
				<template #label>{{ i18n.ts._emojiMaker.chromaKey }}</template>
			</MkSwitch>
			<div v-if="model.chromaKeyEnabled" class="_gaps_s">
				<div :class="$style.colorRow">
					<label :class="$style.colorField">
						<span>{{ i18n.ts._emojiMaker.chromaKeyColor }}</span>
						<input v-model="model.chromaKeyColor" type="color" :class="$style.colorInput"/>
					</label>
					<MkButton small @click="pickCornerColor">
						<i class="ti ti-color-picker"></i> {{ i18n.ts._emojiMaker.chromaKeyPickCorner }}
					</MkButton>
				</div>
				<div :class="$style.grid2">
					<MkRange v-model="model.chromaKeyTolerance" :min="1" :max="80" :step="1">
						<template #label>{{ i18n.ts._emojiMaker.chromaKeyTolerance }}</template>
					</MkRange>
					<MkRange v-model="model.chromaKeyFeather" :min="0" :max="50" :step="1">
						<template #label>{{ i18n.ts._emojiMaker.chromaKeyFeather }}</template>
					</MkRange>
				</div>
			</div>
		</div>
	</MkFolder>

	<MkFolder>
		<template #icon><i class="ti ti-sun"></i></template>
		<template #label>{{ i18n.ts._emojiMaker.brightness }} / {{ i18n.ts._emojiMaker.contrast }}</template>
		<div class="_gaps_s">
			<div :class="$style.grid2">
				<MkRange v-model="model.brightness" :min="40" :max="180" :step="5">
					<template #label>{{ i18n.ts._emojiMaker.brightness }}</template>
				</MkRange>
				<MkRange v-model="model.contrast" :min="40" :max="180" :step="5">
					<template #label>{{ i18n.ts._emojiMaker.contrast }}</template>
				</MkRange>
			</div>
			<div :class="$style.grid2">
				<MkRange v-model="model.saturate" :min="0" :max="200" :step="5">
					<template #label>{{ i18n.ts._emojiMaker.saturate }}</template>
				</MkRange>
				<MkRange v-model="model.hue" :min="-180" :max="180" :step="10">
					<template #label>{{ i18n.ts._emojiMaker.hue }}</template>
				</MkRange>
			</div>
		</div>
	</MkFolder>

	<div :class="$style.grid2">
		<MkInput v-model="model.overlayText" :placeholder="i18n.ts._emojiMaker.overlayTextPlaceholder">
			<template #label>{{ i18n.ts._emojiMaker.overlayText }}</template>
		</MkInput>
		<MkSelect v-model="model.overlayTextPos" :items="posItems">
			<template #label>{{ i18n.ts._emojiMaker.overlayTextPos }}</template>
		</MkSelect>
	</div>

	<div v-if="model.overlayText.trim().length > 0" :class="$style.colorRow">
		<label :class="$style.colorField">
			<span>{{ i18n.ts._emojiMaker.fillColor }}</span>
			<input v-model="model.overlayTextColor" type="color" :class="$style.colorInput"/>
		</label>
		<label :class="$style.colorField">
			<span>{{ i18n.ts._emojiMaker.strokeColor }}</span>
			<input v-model="model.overlayTextStroke" type="color" :class="$style.colorInput"/>
		</label>
	</div>
</div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkRange from '@/components/MkRange.vue';
import MkFolder from '@/components/MkFolder.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { isStudioSupported } from '@/utility/media-studio-bridge.js';
import { sampleCornerColor } from '@/utility/emoji-maker/image-processor.js';
import type { ImageConfig } from '@/utility/emoji-maker/types.js';

const model = defineModel<ImageConfig>({ required: true });
const props = defineProps<{
	loadedImage: HTMLImageElement | null;
}>();

const dragging = ref(false);
const fileInputEl = useTemplateRef('fileInputEl');
const studioAvailable = isStudioSupported();

const fitItems = computed(() => [
	{ label: i18n.ts._emojiMaker.imageFitContain, value: 'contain' as const },
	{ label: i18n.ts._emojiMaker.imageFitCover, value: 'cover' as const },
	{ label: i18n.ts._emojiMaker.imageFitStretch, value: 'stretch' as const },
]);

const posItems = computed(() => [
	{ label: i18n.ts._emojiMaker.posTop, value: 'top' as const },
	{ label: i18n.ts._emojiMaker.posCenter, value: 'center' as const },
	{ label: i18n.ts._emojiMaker.posBottom, value: 'bottom' as const },
]);

function loadImageFile(file: File) {
	if (!file.type.startsWith('image/')) return;
	const reader = new FileReader();
	reader.onload = () => {
		if (typeof reader.result === 'string') {
			model.value.dataUrl = reader.result;
			model.value.offsetX = 0;
			model.value.offsetY = 0;
			model.value.scale = 1;
			model.value.rotation = 0;
		}
	};
	reader.readAsDataURL(file);
}

function onFileChange(ev: Event) {
	const input = ev.target as HTMLInputElement;
	const file = input.files?.[0];
	if (file) loadImageFile(file);
	input.value = '';
}

function onDrop(ev: DragEvent) {
	dragging.value = false;
	const file = ev.dataTransfer?.files?.[0];
	if (file) loadImageFile(file);
}

function onPaste(ev: ClipboardEvent) {
	const items = ev.clipboardData?.items;
	if (!items) return;
	for (const item of items) {
		if (item.type.startsWith('image/')) {
			const f = item.getAsFile();
			if (f) {
				loadImageFile(f);
				break;
			}
		}
	}
}

function onWindowPaste(ev: ClipboardEvent) {
	const target = ev.target as HTMLElement | null;
	if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
	onPaste(ev);
}

function pickCornerColor() {
	if (!props.loadedImage) return;
	model.value.chromaKeyColor = sampleCornerColor(props.loadedImage);
}

async function openMediaStudio() {
	const { dispose } = await os.popupAsyncWithDialog(
		import('@/components/MkMediaStudioDialog.vue').then(x => x.default),
		{ mode: 'emoji' },
		{
			apply: (files: Array<{ file: File }>) => {
				if (files[0]?.file) {
					loadImageFile(files[0].file);
				}
			},
			closed: () => dispose(),
		},
	);
}

onMounted(() => {
	window.addEventListener('paste', onWindowPaste);
});

onUnmounted(() => {
	window.removeEventListener('paste', onWindowPaste);
});
</script>

<style lang="scss" module>
.dropzone {
	border: 2px dashed var(--MI_THEME-divider);
	border-radius: var(--MI-radius);
	padding: 18px 14px;
	text-align: center;
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	transition: border-color 0.15s ease, background-color 0.15s ease;
}

.dragging {
	border-color: var(--MI_THEME-accent);
	background: var(--MI_THEME-accentedBg);
}

.hiddenInput {
	display: none;
}

.dropIcon {
	font-size: 26px;
	opacity: 0.72;
}

.dropHint {
	font-size: 0.85em;
	opacity: 0.78;
}

.grid2 {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
	gap: 10px;
}

.colorRow {
	display: flex;
	flex-wrap: wrap;
	gap: 12px;
	align-items: center;
}

.colorField {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	font-size: 0.88em;
	cursor: pointer;
}

.colorInput {
	width: 34px;
	height: 28px;
	padding: 2px;
	border: 1px solid var(--MI_THEME-divider);
	border-radius: 6px;
	background: var(--MI_THEME-bg);
	cursor: pointer;
}
</style>
