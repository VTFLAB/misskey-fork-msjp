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
const embedUrl = computed(() => `${studioOrigin}/embed.html?mode=${props.mode}`);

let sentInitialFile = false;

function close() {
	dialog.value?.close();
}

async function onMessage(ev: MessageEvent) {
	if (ev.origin !== studioOrigin) return;
	const data = ev.data as { type?: string; payload?: unknown } | undefined;
	if (!data || typeof data !== 'object') return;

	if (data.type === 'studio:ready') {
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
});

onUnmounted(() => {
	window.removeEventListener('message', onMessage);
});
</script>

<style lang="scss" module>
.frame {
	width: 100%;
	height: 100%;
	border: 0;
	display: block;
	background: transparent;
}
</style>
