<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialog"
	:width="1040"
	:height="720"
	:scroll="false"
	:withOkButton="false"
	@close="close()"
	@closed="emit('closed')"
>
	<template #header><i class="ti ti-adjustments"></i> メディア・絵文字スタジオ</template>

	<iframe
		ref="frameEl"
		:src="embedUrl"
		:class="$style.frame"
		allow="clipboard-write"
	></iframe>
</MkModalWindow>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, useTemplateRef } from 'vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import { getStudioOrigin } from '@/utility/media-studio-bridge.js';
import { themeManager } from '@/theme.js';

const props = defineProps<{
	mode: 'media' | 'emoji';
	initialFile?: File | null;
}>();

const emit = defineEmits<{
	(ev: 'apply', files: Array<{ file: File; comment?: string }>): void;
	(ev: 'closed'): void;
}>();

const dialog = useTemplateRef('dialog');
const frameEl = useTemplateRef('frameEl');

const studioOrigin = getStudioOrigin();
const initialScheme = computed(() =>
	(themeManager.currentTheme?.base === 'dark' || window.document.documentElement.dataset.colorScheme === 'dark')
		? 'dark'
		: 'light',
);
const embedUrl = computed(() => `${studioOrigin}/embed.html?mode=${props.mode}&scheme=${initialScheme.value}`);

let sentInitialFile = false;

function close() {
	dialog.value?.close();
}

function sendTheme() {
	const win = frameEl.value?.contentWindow;
	if (!win) return;

	const docEl = window.document.documentElement;
	const colorScheme = (themeManager.currentTheme?.base === 'dark' || docEl.dataset.colorScheme === 'dark') ? 'dark' : 'light';
	const vars: Record<string, string> = {};
	const compiled = themeManager.currentCompiledTheme;

	if (compiled) {
		for (const [k, v] of Object.entries(compiled)) {
			if (typeof v === 'string' || typeof v === 'number') {
				const s = String(v).trim();
				if (s) vars[k] = s;
			}
		}
	} else {
		const inlineStyle = docEl.style;
		for (let i = 0; i < inlineStyle.length; i++) {
			const prop = inlineStyle[i];
			if (prop.startsWith('--MI_THEME-')) {
				const key = prop.slice('--MI_THEME-'.length);
				const val = inlineStyle.getPropertyValue(prop).trim();
				if (val) vars[key] = val;
			}
		}
	}

	const computedStyle = window.getComputedStyle(docEl);
	const fontFamily = computedStyle.fontFamily || undefined;
	const radius = computedStyle.getPropertyValue('--MI-radius').trim() || undefined;

	win.postMessage(
		{
			type: 'studio:theme',
			payload: {
				colorScheme,
				fontFamily,
				radius,
				vars,
			},
		},
		studioOrigin,
	);
}

async function onMessage(ev: MessageEvent) {
	if (ev.origin !== studioOrigin) return;
	const data = ev.data as { type?: string; payload?: unknown } | undefined;
	if (!data || typeof data !== 'object') return;

	if (data.type === 'studio:ready') {
		sendTheme();
		if (props.initialFile && !sentInitialFile && frameEl.value?.contentWindow) {
			sentInitialFile = true;
			const buffer = await props.initialFile.arrayBuffer();
			frameEl.value.contentWindow.postMessage(
				{
					type: 'studio:open-file',
					payload: {
						requestId: `dlg_${Date.now().toString(36)}`,
						mode: props.mode,
						name: props.initialFile.name,
						type: props.initialFile.type,
						buffer,
					},
				},
				studioOrigin,
				[buffer],
			);
		}
	} else if (data.type === 'studio:apply-result') {
		const payload = data.payload as {
			files?: Array<{ name: string; type: string; buffer: ArrayBuffer; comment?: string }>;
		} | undefined;
		const files = (payload?.files ?? []).map(item => ({
			file: new File([item.buffer], item.name, { type: item.type }),
			comment: item.comment,
		}));
		if (files.length > 0) {
			emit('apply', files);
		}
		close();
	} else if (data.type === 'studio:close') {
		close();
	}
}

onMounted(() => {
	window.addEventListener('message', onMessage);
	themeManager.on('themeChanged', sendTheme);
});

onUnmounted(() => {
	window.removeEventListener('message', onMessage);
	themeManager.off('themeChanged', sendTheme);
});
</script>

<style lang="scss" module>
.frame {
	width: 100%;
	height: 100%;
	border: 0;
	display: block;
	background: var(--MI_THEME-bg);
}
</style>
