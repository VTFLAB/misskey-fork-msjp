<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	:class="[$style.root, { [$style.clickable]: Boolean(speech.to) }]"
	class="_panel _shadow"
	role="status"
	aria-live="polite"
>
	<button
		v-if="speech.to"
		class="_button"
		:class="$style.bodyButton"
		@click="onOpen"
	>
		<i v-if="speech.iconClass" :class="[$style.icon, speech.iconClass]"></i>
		<span :class="$style.texts">
			<span :class="$style.text">{{ speech.text }}</span>
			<span v-if="speech.subtext" :class="$style.subtext">{{ speech.subtext }}</span>
		</span>
	</button>
	<div v-else :class="$style.bodyStatic">
		<i v-if="speech.iconClass" :class="[$style.icon, speech.iconClass]"></i>
		<div :class="$style.texts">
			<div :class="$style.text">{{ speech.text }}</div>
			<div v-if="speech.subtext" :class="$style.subtext">{{ speech.subtext }}</div>
		</div>
	</div>

	<button
		class="_button"
		:class="$style.close"
		:aria-label="i18n.ts._codexPet.closeSpeech"
		@click.stop="emit('close')"
	>
		<i class="ti ti-x"></i>
	</button>
	<div :class="$style.tail" aria-hidden="true"></div>
</div>
</template>

<script lang="ts" setup>
import { i18n } from '@/i18n.js';
import { mainRouter } from '@/router.js';
import type { PetSpeechEvent } from '@/utility/codex-pet/types.js';

const props = defineProps<{
	speech: PetSpeechEvent;
}>();

const emit = defineEmits<{
	(ev: 'close'): void;
}>();

function onOpen(): void {
	if (!props.speech.to) return;
	mainRouter.pushByPath(props.speech.to);
	emit('close');
}
</script>

<style lang="scss" module>
.root {
	position: relative;
	display: flex;
	align-items: flex-start;
	gap: 6px;
	max-width: 240px;
	min-width: 120px;
	padding: 8px 10px;
	font-size: 0.82em;
	line-height: 1.35;
	color: var(--MI_THEME-fg);
	background: var(--MI_THEME-panel);
	border: 1px solid var(--MI_THEME-divider);
	overflow: visible;
	pointer-events: auto;

	&.clickable:hover {
		border-color: var(--MI_THEME-accent);
	}
}

.bodyButton,
.bodyStatic {
	display: flex;
	align-items: flex-start;
	gap: 7px;
	flex: 1 1 auto;
	min-width: 0;
	text-align: left;
}

.bodyButton {
	color: inherit;
}

.icon {
	flex: 0 0 auto;
	margin-top: 2px;
	font-size: 1.1em;
	color: var(--MI_THEME-accent);
}

.texts {
	display: flex;
	flex-direction: column;
	gap: 2px;
	min-width: 0;
}

.text {
	font-weight: 600;
	word-break: break-word;
}

.subtext {
	font-size: 0.9em;
	opacity: 0.78;
	display: -webkit-box;
	-webkit-line-clamp: 2;
	-webkit-box-orient: vertical;
	overflow: hidden;
	word-break: break-word;
}

.close {
	flex: 0 0 auto;
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 20px;
	border-radius: 999px;
	opacity: 0.6;
	color: var(--MI_THEME-fg);

	&:hover {
		opacity: 1;
		background: var(--MI_THEME-buttonHoverBg);
	}
}

.tail {
	position: absolute;
	left: 50%;
	bottom: -6px;
	width: 10px;
	height: 10px;
	transform: translateX(-50%) rotate(45deg);
	background: var(--MI_THEME-panel);
	border-right: 1px solid var(--MI_THEME-divider);
	border-bottom: 1px solid var(--MI_THEME-divider);
}
</style>
