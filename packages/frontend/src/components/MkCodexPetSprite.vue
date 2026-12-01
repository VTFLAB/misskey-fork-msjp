<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<canvas
	ref="canvasEl"
	:class="$style.canvas"
	:style="{ width: `${width}px`, height: `${height}px` }"
	:aria-hidden="ariaHidden"
></canvas>
</template>

<script lang="ts" setup>
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import { prefer } from '@/preferences.js';
import {
	CANONICAL_CELL_HEIGHT,
	CANONICAL_CELL_WIDTH,
	SPRITE_COLS,
} from '@/utility/codex-pet/types.js';
import type { PetRowName } from '@/utility/codex-pet/types.js';
import { getRowCount, getRowFrameCount, getRowFrameDurationMs, getRowIndex, lookDirectionToCell } from '@/utility/codex-pet/animation.js';

const props = withDefaults(defineProps<{
	src: string;
	spriteVersion?: 1 | 2;
	rowName?: PetRowName;
	lookDirection?: number | null;
	width?: number;
	height?: number;
	paused?: boolean;
	fps?: number;
	ariaHidden?: boolean;
}>(), {
	spriteVersion: 2,
	rowName: 'idle',
	lookDirection: null,
	width: Math.round(CANONICAL_CELL_WIDTH * 0.75),
	height: Math.round(CANONICAL_CELL_HEIGHT * 0.75),
	paused: false,
	fps: undefined,
	ariaHidden: true,
});

const emit = defineEmits<{
	(ev: 'error'): void;
	(ev: 'loaded', size: { width: number; height: number }): void;
}>();

const canvasEl = useTemplateRef('canvasEl');
const imageReady = ref(false);
let loadedImg: HTMLImageElement | null = null;
let rafId: number | null = null;
let frameIndex = 0;
let lastFrameTime = 0;
let lastDrawnRow = -1;
let lastDrawnCol = -1;
let lastDrawnScale = -1;
let lastDrawnSrc = '';

const reducedMotionMedia = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
	? window.matchMedia('(prefers-reduced-motion: reduce)')
	: null;

function isMotionReduced(): boolean {
	return !prefer.s.animation || Boolean(reducedMotionMedia?.matches);
}

function getTargetCell(): { row: number; col: number; animated: boolean } {
	if (props.lookDirection != null && props.spriteVersion === 2) {
		const cell = lookDirectionToCell(props.lookDirection);
		return { row: cell.row, col: cell.col, animated: false };
	}
	const row = getRowIndex(props.rowName);
	if (props.paused || isMotionReduced()) {
		return { row, col: 0, animated: false };
	}
	const frameCount = getRowFrameCount(props.rowName);
	return { row, col: frameIndex % frameCount, animated: true };
}

function drawCurrentCell(force = false): void {
	const canvas = canvasEl.value;
	if (!canvas || !loadedImg || !imageReady.value) return;
	const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
	const targetW = Math.max(1, Math.round(props.width * dpr));
	const targetH = Math.max(1, Math.round(props.height * dpr));
	if (canvas.width !== targetW || canvas.height !== targetH) {
		canvas.width = targetW;
		canvas.height = targetH;
		force = true;
	}

	const { row, col } = getTargetCell();
	if (!force && row === lastDrawnRow && col === lastDrawnCol && dpr === lastDrawnScale && props.src === lastDrawnSrc) {
		return;
	}

	const ctx = canvas.getContext('2d');
	if (!ctx) return;

	const totalRows = getRowCount(props.spriteVersion);
	const cellW = loadedImg.naturalWidth / SPRITE_COLS;
	const cellH = loadedImg.naturalHeight / totalRows;
	if (cellW <= 0 || cellH <= 0) return;

	ctx.clearRect(0, 0, targetW, targetH);
	ctx.imageSmoothingEnabled = true;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(
		loadedImg,
		col * cellW,
		row * cellH,
		cellW,
		cellH,
		0,
		0,
		targetW,
		targetH,
	);

	lastDrawnRow = row;
	lastDrawnCol = col;
	lastDrawnScale = dpr;
	lastDrawnSrc = props.src;
}

function stopLoop(): void {
	if (rafId != null) {
		window.cancelAnimationFrame(rafId);
		rafId = null;
	}
}

function tick(now: number): void {
	const { animated } = getTargetCell();
	if (!animated || !imageReady.value) {
		drawCurrentCell();
		rafId = null;
		return;
	}

	const frameCount = getRowFrameCount(props.rowName);
	if (lastFrameTime === 0) {
		lastFrameTime = now;
		drawCurrentCell(true);
	} else {
		const elapsed = Math.min(now - lastFrameTime, 1000);
		let currentDuration = props.fps != null
			? 1000 / Math.max(1, props.fps)
			: getRowFrameDurationMs(props.rowName, frameIndex);

		if (elapsed >= currentDuration) {
			let remaining = elapsed;
			while (remaining >= currentDuration) {
				remaining -= currentDuration;
				frameIndex = (frameIndex + 1) % frameCount;
				currentDuration = props.fps != null
					? 1000 / Math.max(1, props.fps)
					: getRowFrameDurationMs(props.rowName, frameIndex);
			}
			lastFrameTime = now - remaining;
			drawCurrentCell();
		}
	}

	rafId = window.requestAnimationFrame(tick);
}

function syncLoop(): void {
	stopLoop();
	drawCurrentCell(true);
	const { animated } = getTargetCell();
	if (animated && imageReady.value) {
		lastFrameTime = 0;
		rafId = window.requestAnimationFrame(tick);
	}
}

function loadSource(src: string): void {
	imageReady.value = false;
	lastDrawnRow = -1;
	lastDrawnCol = -1;
	if (!src) return;

	const img = new Image();
	img.decoding = 'async';
	img.onload = () => {
		if (props.src !== src) return;
		loadedImg = img;
		imageReady.value = true;
		emit('loaded', { width: img.naturalWidth, height: img.naturalHeight });
		syncLoop();
	};
	img.onerror = () => {
		if (props.src !== src) return;
		imageReady.value = false;
		loadedImg = null;
		emit('error');
	};
	img.src = src;
}

watch(() => props.src, (next) => {
	loadSource(next);
}, { immediate: true });

watch(() => [props.rowName, props.spriteVersion, props.lookDirection, props.paused, props.fps], () => {
	frameIndex = 0;
	syncLoop();
});

watch(() => [props.width, props.height], () => {
	drawCurrentCell(true);
});

watch(() => prefer.s.animation, () => {
	syncLoop();
});

onMounted(() => {
	if (imageReady.value) {
		syncLoop();
	}
});

onUnmounted(() => {
	stopLoop();
	loadedImg = null;
});
</script>

<style lang="scss" module>
.canvas {
	display: block;
	user-select: none;
	pointer-events: none;
}
</style>
