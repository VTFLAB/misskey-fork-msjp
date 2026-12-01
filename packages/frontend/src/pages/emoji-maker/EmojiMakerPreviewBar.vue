<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_panel _gaps_s" :class="$style.root">
	<div :class="$style.headerRow">
		<span :class="$style.title">{{ i18n.ts._emojiMaker.previewTitle }}</span>
		<div :class="$style.bgButtons">
			<MkButton small :primary="bgMode === 'checker'" @click="bgMode = 'checker'">{{ i18n.ts._emojiMaker.previewBgChecker }}</MkButton>
			<MkButton small :primary="bgMode === 'light'" @click="bgMode = 'light'">{{ i18n.ts._emojiMaker.previewBgLight }}</MkButton>
			<MkButton small :primary="bgMode === 'dark'" @click="bgMode = 'dark'">{{ i18n.ts._emojiMaker.previewBgDark }}</MkButton>
		</div>
	</div>

	<div :class="$style.previewStages">
		<div :class="$style.stageItem">
			<div :class="[$style.box, $style.boxLarge, $style[`bg_${bgMode}`]]">
				<canvas ref="canvasLargeEl" width="128" height="128" :class="$style.canvasLarge"></canvas>
			</div>
			<span :class="$style.cap">{{ i18n.ts._emojiMaker.previewSizeLarge }}</span>
		</div>

		<div :class="$style.stageItem">
			<div :class="[$style.box, $style.boxNote, $style[`bg_${bgMode}`]]">
				<canvas ref="canvasNoteEl" width="64" height="64" :class="$style.canvasNote"></canvas>
			</div>
			<span :class="$style.cap">{{ i18n.ts._emojiMaker.previewSizeNote }}</span>
		</div>

		<div :class="$style.stageItem">
			<div :class="[$style.box, $style.boxReaction, $style[`bg_${bgMode}`]]">
				<canvas ref="canvasReactionEl" width="44" height="44" :class="$style.canvasReaction"></canvas>
			</div>
			<span :class="$style.cap">{{ i18n.ts._emojiMaker.previewSizeReaction }}</span>
		</div>
	</div>
</div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import MkButton from '@/components/MkButton.vue';
import { i18n } from '@/i18n.js';
import { isAnimatedSetup, renderAnimatedFrame } from '@/utility/emoji-maker/animations.js';
import type { AnimationConfig, EffectConfig } from '@/utility/emoji-maker/types.js';

const props = defineProps<{
	baseCanvas: HTMLCanvasElement;
	animation: AnimationConfig;
	effects: EffectConfig;
}>();

const bgMode = ref<'checker' | 'light' | 'dark'>('checker');
const canvasLargeEl = useTemplateRef('canvasLargeEl');
const canvasNoteEl = useTemplateRef('canvasNoteEl');
const canvasReactionEl = useTemplateRef('canvasReactionEl');

let rafId = 0;
let lastFrameStamp = 0;
let frameIndex = 0;

function drawAll(t: number) {
	if (canvasLargeEl.value) {
		renderAnimatedFrame(props.baseCanvas, canvasLargeEl.value, t, props.animation, props.effects);
	}
	if (canvasNoteEl.value) {
		renderAnimatedFrame(props.baseCanvas, canvasNoteEl.value, t, props.animation, props.effects);
	}
	if (canvasReactionEl.value) {
		renderAnimatedFrame(props.baseCanvas, canvasReactionEl.value, t, props.animation, props.effects);
	}
}

function tick(now: number) {
	const animated = isAnimatedSetup(props.animation, props.effects);
	if (!animated) {
		drawAll(0);
	} else {
		const intervalMs = Math.max(25, 1000 / Math.max(1, props.animation.fps));
		if (now - lastFrameStamp >= intervalMs) {
			lastFrameStamp = now;
			const totalFrames = Math.max(2, props.animation.frames);
			frameIndex = (frameIndex + 1) % totalFrames;
			drawAll(frameIndex / totalFrames);
		}
	}
	rafId = window.requestAnimationFrame(tick);
}

defineExpose({
	refresh: () => drawAll(0),
});

onMounted(() => {
	drawAll(0);
	rafId = window.requestAnimationFrame(tick);
});

onUnmounted(() => {
	if (rafId) window.cancelAnimationFrame(rafId);
});
</script>

<style lang="scss" module>
.root {
	padding: 14px;
}

.headerRow {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	flex-wrap: wrap;
}

.title {
	font-weight: 700;
	font-size: 0.92em;
}

.bgButtons {
	display: flex;
	gap: 4px;
}

.previewStages {
	display: flex;
	align-items: flex-end;
	justify-content: space-around;
	gap: 12px;
	flex-wrap: wrap;
	padding-top: 6px;
}

.stageItem {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 6px;
}

.box {
	display: grid;
	place-items: center;
	border-radius: var(--MI-radius);
	border: 1px solid var(--MI_THEME-divider);
}

.boxLarge {
	width: 144px;
	height: 144px;
}

.boxNote {
	width: 48px;
	height: 48px;
}

.boxReaction {
	width: 36px;
	height: 36px;
}

.bg_checker {
	background-image:
		linear-gradient(45deg, rgb(128 128 128 / 15%) 25%, transparent 25%),
		linear-gradient(-45deg, rgb(128 128 128 / 15%) 25%, transparent 25%),
		linear-gradient(45deg, transparent 75%, rgb(128 128 128 / 15%) 75%),
		linear-gradient(-45deg, transparent 75%, rgb(128 128 128 / 15%) 75%);
	background-size: 14px 14px;
	background-position: 0 0, 0 7px, 7px -7px, -7px 0;
}

.bg_light {
	background: #f5f5f5;
}

.bg_dark {
	background: #1c1c1e;
}

.canvasLarge {
	width: 128px;
	height: 128px;
}

.canvasNote {
	width: 28px;
	height: 28px;
}

.canvasReaction {
	width: 22px;
	height: 22px;
}

.cap {
	font-size: 0.78em;
	opacity: 0.75;
}
</style>
