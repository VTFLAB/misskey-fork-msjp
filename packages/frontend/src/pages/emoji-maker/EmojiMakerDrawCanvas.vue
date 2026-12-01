<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<div :class="$style.topBar">
		<MkSelect v-model="selectedTemplateId" :items="templateItems" :class="$style.templateSelect">
			<template #label>{{ i18n.ts._emojiMaker.drawTemplates }}</template>
		</MkSelect>
		<MkButton small primary @click="applySelectedTemplate">
			<i class="ti ti-template"></i> {{ i18n.ts._emojiMaker.drawTemplateSelect }}
		</MkButton>
	</div>

	<div :class="$style.toolbar">
		<MkButton
			v-for="t in tools"
			:key="t.id"
			small
			:primary="tool === t.id"
			@click="tool = t.id"
		>
			<i :class="t.icon"></i> {{ t.label }}
		</MkButton>

		<span :class="$style.divider"></span>

		<MkButton small :disabled="undoCount === 0" @click="undo">
			<i class="ti ti-arrow-back-up"></i>
		</MkButton>
		<MkButton small :disabled="redoCount === 0" @click="redo">
			<i class="ti ti-arrow-forward-up"></i>
		</MkButton>

		<span :class="$style.divider"></span>

		<MkButton small :primary="showGrid" @click="showGrid = !showGrid">
			<i class="ti ti-grid-dots"></i> {{ i18n.ts._emojiMaker.drawGrid }}
		</MkButton>
		<MkButton small :primary="mirrorX" @click="mirrorX = !mirrorX">
			<i class="ti ti-flip-horizontal"></i> {{ i18n.ts._emojiMaker.drawMirrorX }}
		</MkButton>
		<MkButton small :primary="pixelMode" @click="pixelMode = !pixelMode">
			<i class="ti ti-square"></i> {{ i18n.ts._emojiMaker.drawPixelMode }}
		</MkButton>
	</div>

	<div :class="$style.toolOptions">
		<label :class="$style.colorField">
			<span>{{ i18n.ts._emojiMaker.drawColor }}</span>
			<input v-model="drawColor" type="color" :class="$style.colorInput"/>
		</label>
		<MkRange v-if="tool === 'brush' || tool === 'eraser'" v-model="brushSize" :min="2" :max="48" :step="1" :class="$style.brushRange">
			<template #label>{{ i18n.ts._emojiMaker.drawBrushSize }}</template>
		</MkRange>
		<MkSelect v-if="tool === 'shape'" v-model="shapeType" :items="shapeItems" :class="$style.shapeSelect">
			<template #label>{{ i18n.ts._emojiMaker.drawShapeType }}</template>
		</MkSelect>
		<div :class="$style.zoomGroup">
			<MkButton small @click="zoom = Math.max(0.5, Number((zoom - 0.25).toFixed(2)))"><i class="ti ti-zoom-out"></i></MkButton>
			<MkButton small @click="zoom = 1">{{ Math.round(zoom * 100) }}%</MkButton>
			<MkButton small @click="zoom = Math.min(3, Number((zoom + 0.25).toFixed(2)))"><i class="ti ti-zoom-in"></i></MkButton>
		</div>
	</div>

	<MkInfo v-if="activeLayer?.locked" warn>{{ i18n.ts._emojiMaker.layerLockedHint }}</MkInfo>
	<MkInfo v-else-if="activeLayer && activeLayer.kind !== 'raster' && (tool === 'brush' || tool === 'eraser' || tool === 'fill')">
		{{ i18n.ts._emojiMaker.layerVectorDrawHint }}
	</MkInfo>

	<div :class="$style.stageWrap">
		<div :class="$style.stageScroll">
			<div
				:class="$style.canvasFrame"
				:style="{ width: `${256 * zoom}px`, height: `${256 * zoom}px` }"
			>
				<canvas
					ref="stageCanvasEl"
					width="256"
					height="256"
					:class="$style.stageCanvas"
					@pointerdown="onPointerDown"
					@pointermove="onPointerMove"
					@pointerup="onPointerUp"
					@pointercancel="onPointerUp"
				></canvas>
				<div
					v-if="showGrid"
					:class="$style.gridOverlay"
					:style="{ backgroundSize: `${(pixelMode ? 8 : 32) * zoom}px ${(pixelMode ? 8 : 32) * zoom}px` }"
				></div>
				<div
					v-if="selectionBox"
					:class="$style.selectionBox"
					:style="{
						left: `${selectionBox.x * zoom}px`,
						top: `${selectionBox.y * zoom}px`,
						width: `${selectionBox.w * zoom}px`,
						height: `${selectionBox.h * zoom}px`,
					}"
				></div>
			</div>
		</div>
	</div>

	<EmojiMakerLayersPanel
		:layers="layers"
		:selectedLayerId="selectedLayerId"
		@select="(id) => selectedLayerId = id"
		@addRaster="addRasterLayer"
		@addText="addTextLayer"
		@duplicate="duplicateLayerById"
		@remove="removeLayerById"
		@move="moveLayer"
		@mergeDown="mergeLayerDown"
		@rasterize="rasterizeLayerById"
		@changed="recompose"
	/>
</div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkRange from '@/components/MkRange.vue';
import MkInfo from '@/components/MkInfo.vue';
import EmojiMakerLayersPanel from './EmojiMakerLayersPanel.vue';
import { i18n } from '@/i18n.js';
import { CANVAS_SIZE } from '@/utility/emoji-maker/animations.js';
import {
	composeLayers,
	createLayerCanvas,
	floodFillLayer,
	getLayerBounds,
	loadDataUrlIntoCanvas,
	pickColorFromCanvas,
	rasterizeLayerToCanvas,
	serializeLayers,
	strokeLineOnLayer,
} from '@/utility/emoji-maker/canvas-engine.js';
import { DRAW_TEMPLATES } from '@/utility/emoji-maker/templates.js';
import type { DrawLayer, DrawTool, ShapeType } from '@/utility/emoji-maker/types.js';

const layers = defineModel<DrawLayer[]>({ required: true });

const emit = defineEmits<{
	(ev: 'rendered', canvas: HTMLCanvasElement): void;
}>();

const stageCanvasEl = useTemplateRef('stageCanvasEl');
const rasterMap = new Map<string, HTMLCanvasElement>();
const offscreenCompose = createLayerCanvas(CANVAS_SIZE);

const selectedTemplateId = ref<string>(DRAW_TEMPLATES[0].id);
const selectedLayerId = ref<string | null>(layers.value[layers.value.length - 1]?.id ?? null);
const tool = ref<DrawTool>('brush');
const shapeType = ref<ShapeType>('roundRect');
const drawColor = ref<string>('#ff4d4f');
const brushSize = ref<number>(10);
const mirrorX = ref<boolean>(false);
const showGrid = ref<boolean>(false);
const pixelMode = ref<boolean>(false);
const zoom = ref<number>(1);

type HistorySnap = DrawLayer[];
const undoStack = ref<HistorySnap[]>([]);
const redoStack = ref<HistorySnap[]>([]);
const undoCount = computed(() => undoStack.value.length);
const redoCount = computed(() => redoStack.value.length);

const templateItems = computed(() =>
	DRAW_TEMPLATES.map(t => ({ label: t.name, value: t.id })),
);

const tools = computed(() => [
	{ id: 'select' as const, label: i18n.ts._emojiMaker.drawToolSelect, icon: 'ti ti-pointer' },
	{ id: 'brush' as const, label: i18n.ts._emojiMaker.drawToolBrush, icon: 'ti ti-brush' },
	{ id: 'eraser' as const, label: i18n.ts._emojiMaker.drawToolEraser, icon: 'ti ti-eraser' },
	{ id: 'fill' as const, label: i18n.ts._emojiMaker.drawToolFill, icon: 'ti ti-bucket-droplet' },
	{ id: 'shape' as const, label: i18n.ts._emojiMaker.drawToolShape, icon: 'ti ti-shapes' },
	{ id: 'text' as const, label: i18n.ts._emojiMaker.drawToolText, icon: 'ti ti-letter-t' },
	{ id: 'eyedropper' as const, label: i18n.ts._emojiMaker.drawToolEyedropper, icon: 'ti ti-color-picker' },
]);

const shapeItems = computed(() => [
	{ label: i18n.ts._emojiMaker.shapeRoundRect, value: 'roundRect' as ShapeType },
	{ label: i18n.ts._emojiMaker.shapeRect, value: 'rect' as ShapeType },
	{ label: i18n.ts._emojiMaker.shapeEllipse, value: 'ellipse' as ShapeType },
	{ label: i18n.ts._emojiMaker.shapeStar, value: 'star' as ShapeType },
	{ label: i18n.ts._emojiMaker.shapeHeart, value: 'heart' as ShapeType },
	{ label: i18n.ts._emojiMaker.shapeBubble, value: 'bubble' as ShapeType },
	{ label: i18n.ts._emojiMaker.shapeLine, value: 'line' as ShapeType },
]);

const activeLayer = computed(() =>
	layers.value.find(l => l.id === selectedLayerId.value) ?? null,
);

const selectionBox = computed(() => {
	if (tool.value !== 'select' || !activeLayer.value) return null;
	return getLayerBounds(activeLayer.value);
});

async function syncRasterBuffersFromLayers() {
	const validIds = new Set(layers.value.map(l => l.id));
	for (const existingId of rasterMap.keys()) {
		if (!validIds.has(existingId)) {
			rasterMap.delete(existingId);
		}
	}
	for (const layer of layers.value) {
		if (layer.kind === 'raster' && !rasterMap.has(layer.id)) {
			const c = createLayerCanvas(CANVAS_SIZE);
			if (layer.imageDataUrl) {
				await loadDataUrlIntoCanvas(layer.imageDataUrl, c);
			}
			rasterMap.set(layer.id, c);
		}
	}
	if (!selectedLayerId.value || !validIds.has(selectedLayerId.value)) {
		selectedLayerId.value = layers.value[layers.value.length - 1]?.id ?? null;
	}
	recompose();
}

function recompose() {
	composeLayers(layers.value, rasterMap, offscreenCompose);
	const stage = stageCanvasEl.value;
	if (stage) {
		const ctx = stage.getContext('2d');
		if (ctx) {
			ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
			ctx.drawImage(offscreenCompose, 0, 0);
		}
	}
	emit('rendered', offscreenCompose);
}

function pushUndoSnapshot() {
	const snap = serializeLayers(layers.value, rasterMap);
	undoStack.value = [...undoStack.value.slice(-29), snap];
	redoStack.value = [];
}

async function restoreSnapshot(snap: DrawLayer[]) {
	rasterMap.clear();
	layers.value = snap.map(l => ({ ...l }));
	for (const layer of layers.value) {
		if (layer.kind === 'raster') {
			const c = createLayerCanvas(CANVAS_SIZE);
			if (layer.imageDataUrl) {
				await loadDataUrlIntoCanvas(layer.imageDataUrl, c);
			}
			rasterMap.set(layer.id, c);
		}
	}
	recompose();
}

async function undo() {
	const prev = undoStack.value[undoStack.value.length - 1];
	if (!prev) return;
	const current = serializeLayers(layers.value, rasterMap);
	undoStack.value = undoStack.value.slice(0, -1);
	redoStack.value = [...redoStack.value, current];
	await restoreSnapshot(prev);
}

async function redo() {
	const next = redoStack.value[redoStack.value.length - 1];
	if (!next) return;
	const current = serializeLayers(layers.value, rasterMap);
	redoStack.value = redoStack.value.slice(0, -1);
	undoStack.value = [...undoStack.value, current];
	await restoreSnapshot(next);
}

function exportCurrentLayers(): DrawLayer[] {
	return serializeLayers(layers.value, rasterMap);
}

async function loadExternalLayers(newLayers: DrawLayer[]) {
	rasterMap.clear();
	undoStack.value = [];
	redoStack.value = [];
	layers.value = newLayers;
	await syncRasterBuffersFromLayers();
	selectedLayerId.value = layers.value[layers.value.length - 1]?.id ?? null;
}

defineExpose({
	exportCurrentLayers,
	loadExternalLayers,
	recompose,
});

async function applySelectedTemplate() {
	const tpl = DRAW_TEMPLATES.find(t => t.id === selectedTemplateId.value);
	if (!tpl) return;
	pushUndoSnapshot();
	pixelMode.value = tpl.pixelModeDefault;
	showGrid.value = tpl.pixelModeDefault;
	rasterMap.clear();
	layers.value = tpl.createLayers();
	await syncRasterBuffersFromLayers();
	selectedLayerId.value = layers.value[layers.value.length - 1]?.id ?? null;
}

function addRasterLayer() {
	pushUndoSnapshot();
	const id = `layer_${Math.random().toString(36).slice(2, 10)}`;
	const c = createLayerCanvas(CANVAS_SIZE);
	rasterMap.set(id, c);
	layers.value = [
		...layers.value,
		{
			id,
			name: `レイヤー ${layers.value.length + 1}`,
			kind: 'raster',
			visible: true,
			locked: false,
			opacity: 1,
			blendMode: 'source-over',
			x: 0,
			y: 0,
			scaleX: 1,
			scaleY: 1,
			rotation: 0,
			imageDataUrl: null,
		},
	];
	selectedLayerId.value = id;
	recompose();
}

function addTextLayer(x = 128, y = 128) {
	pushUndoSnapshot();
	const id = `layer_${Math.random().toString(36).slice(2, 10)}`;
	layers.value = [
		...layers.value,
		{
			id,
			name: 'テキスト',
			kind: 'text',
			visible: true,
			locked: false,
			opacity: 1,
			blendMode: 'source-over',
			x,
			y,
			scaleX: 1,
			scaleY: 1,
			rotation: 0,
			text: 'にゃん',
			fontFamily: 'sans-serif',
			fontSize: 44,
			fontWeight: '900',
			color: drawColor.value,
			strokeColor: '#ffffff',
			strokeWidth: 8,
		},
	];
	selectedLayerId.value = id;
	tool.value = 'select';
	recompose();
}

function duplicateLayerById(id: string) {
	const idx = layers.value.findIndex(l => l.id === id);
	if (idx < 0) return;
	pushUndoSnapshot();
	const src = layers.value[idx];
	const copyId = `layer_${Math.random().toString(36).slice(2, 10)}`;
	const copy: DrawLayer = { ...src, id: copyId, name: `${src.name} (複製)` };
	if (src.kind === 'raster') {
		const srcBuf = rasterMap.get(src.id);
		const newBuf = createLayerCanvas(CANVAS_SIZE);
		if (srcBuf) {
			newBuf.getContext('2d')?.drawImage(srcBuf, 0, 0);
		}
		rasterMap.set(copyId, newBuf);
	}
	const next = [...layers.value];
	next.splice(idx + 1, 0, copy);
	layers.value = next;
	selectedLayerId.value = copyId;
	recompose();
}

function removeLayerById(id: string) {
	if (layers.value.length <= 1) return;
	pushUndoSnapshot();
	rasterMap.delete(id);
	layers.value = layers.value.filter(l => l.id !== id);
	if (selectedLayerId.value === id) {
		selectedLayerId.value = layers.value[layers.value.length - 1]?.id ?? null;
	}
	recompose();
}

function moveLayer(index: number, delta: number) {
	const target = index + delta;
	if (target < 0 || target >= layers.value.length) return;
	pushUndoSnapshot();
	const next = [...layers.value];
	const [item] = next.splice(index, 1);
	next.splice(target, 0, item);
	layers.value = next;
	recompose();
}

function rasterizeLayerById(id: string) {
	const idx = layers.value.findIndex(l => l.id === id);
	if (idx < 0) return;
	const target = layers.value[idx];
	if (target.kind === 'raster') return;
	pushUndoSnapshot();
	const buf = rasterizeLayerToCanvas(target, rasterMap);
	rasterMap.set(id, buf);
	const next = [...layers.value];
	next[idx] = {
		id: target.id,
		name: target.name,
		kind: 'raster',
		visible: target.visible,
		locked: target.locked,
		opacity: target.opacity,
		blendMode: target.blendMode,
		x: 0,
		y: 0,
		scaleX: 1,
		scaleY: 1,
		rotation: 0,
		imageDataUrl: buf.toDataURL('image/png'),
	};
	layers.value = next;
	recompose();
}

function mergeLayerDown(id: string) {
	const idx = layers.value.findIndex(l => l.id === id);
	if (idx <= 0) return;
	pushUndoSnapshot();
	const top = layers.value[idx];
	const bottom = layers.value[idx - 1];
	const merged = createLayerCanvas(CANVAS_SIZE);
	composeLayers([bottom, top], rasterMap, merged);
	rasterMap.delete(top.id);
	rasterMap.set(bottom.id, merged);
	const next = [...layers.value];
	next[idx - 1] = {
		id: bottom.id,
		name: bottom.name,
		kind: 'raster',
		visible: true,
		locked: bottom.locked,
		opacity: 1,
		blendMode: 'source-over',
		x: 0,
		y: 0,
		scaleX: 1,
		scaleY: 1,
		rotation: 0,
		imageDataUrl: merged.toDataURL('image/png'),
	};
	next.splice(idx, 1);
	layers.value = next;
	selectedLayerId.value = bottom.id;
	recompose();
}

let activePointerId: number | null = null;
let lastPt: { x: number; y: number } | null = null;
let shapeLayerId: string | null = null;
let shapeOrigin: { x: number; y: number } | null = null;
let dragStartLayerPos: { x: number; y: number } | null = null;

function getStageCoords(ev: PointerEvent): { x: number; y: number } {
	const el = stageCanvasEl.value;
	if (!el) return { x: 0, y: 0 };
	const rect = el.getBoundingClientRect();
	return {
		x: ((ev.clientX - rect.left) / rect.width) * CANVAS_SIZE,
		y: ((ev.clientY - rect.top) / rect.height) * CANVAS_SIZE,
	};
}

function onPointerDown(ev: PointerEvent) {
	const stage = stageCanvasEl.value;
	if (!stage) return;
	stage.setPointerCapture(ev.pointerId);
	activePointerId = ev.pointerId;
	const pt = getStageCoords(ev);
	lastPt = pt;

	if (tool.value === 'eyedropper') {
		const picked = pickColorFromCanvas(offscreenCompose, pt.x, pt.y);
		if (picked) drawColor.value = picked;
		tool.value = 'brush';
		activePointerId = null;
		return;
	}

	if (tool.value === 'text') {
		addTextLayer(Math.round(pt.x), Math.round(pt.y));
		activePointerId = null;
		return;
	}

	if (tool.value === 'shape') {
		pushUndoSnapshot();
		const id = `layer_${Math.random().toString(36).slice(2, 10)}`;
		shapeLayerId = id;
		shapeOrigin = pt;
		layers.value = [
			...layers.value,
			{
				id,
				name: 'シェイプ',
				kind: 'shape',
				shapeType: shapeType.value,
				visible: true,
				locked: false,
				opacity: 1,
				blendMode: 'source-over',
				x: pt.x,
				y: pt.y,
				scaleX: 1,
				scaleY: 1,
				rotation: 0,
				width: 16,
				height: 16,
				fillColor: drawColor.value,
				fillEnabled: true,
				strokeColor: '#3a2414',
				strokeWidth: 6,
			},
		];
		selectedLayerId.value = id;
		recompose();
		return;
	}

	const layer = activeLayer.value;
	if (!layer) return;

	if (tool.value === 'select') {
		if (layer.locked) return;
		pushUndoSnapshot();
		dragStartLayerPos = { x: layer.x, y: layer.y };
		return;
	}

	if (layer.locked || layer.kind !== 'raster') return;
	const buf = rasterMap.get(layer.id);
	if (!buf) return;

	if (tool.value === 'fill') {
		pushUndoSnapshot();
		floodFillLayer(buf, pt.x - layer.x, pt.y - layer.y, drawColor.value);
		recompose();
		activePointerId = null;
		return;
	}

	if (tool.value === 'brush' || tool.value === 'eraser') {
		pushUndoSnapshot();
		strokeLineOnLayer(buf, pt.x - layer.x, pt.y - layer.y, pt.x - layer.x, pt.y - layer.y, {
			color: drawColor.value,
			size: brushSize.value,
			erase: tool.value === 'eraser',
			mirrorX: mirrorX.value,
			pixelMode: pixelMode.value,
		});
		recompose();
	}
}

function onPointerMove(ev: PointerEvent) {
	if (activePointerId !== ev.pointerId || !lastPt) return;
	const pt = getStageCoords(ev);

	if (tool.value === 'shape' && shapeLayerId && shapeOrigin) {
		const target = layers.value.find(l => l.id === shapeLayerId);
		if (target && target.kind === 'shape') {
			target.x = (shapeOrigin.x + pt.x) / 2;
			target.y = (shapeOrigin.y + pt.y) / 2;
			target.width = Math.max(12, Math.abs(pt.x - shapeOrigin.x));
			target.height = Math.max(12, Math.abs(pt.y - shapeOrigin.y));
			recompose();
		}
		return;
	}

	const layer = activeLayer.value;
	if (!layer || layer.locked) return;

	if (tool.value === 'select' && dragStartLayerPos) {
		layer.x = Math.round(dragStartLayerPos.x + (pt.x - lastPt.x));
		layer.y = Math.round(dragStartLayerPos.y + (pt.y - lastPt.y));
		recompose();
		return;
	}

	if ((tool.value === 'brush' || tool.value === 'eraser') && layer.kind === 'raster') {
		const buf = rasterMap.get(layer.id);
		if (!buf) return;
		strokeLineOnLayer(buf, lastPt.x - layer.x, lastPt.y - layer.y, pt.x - layer.x, pt.y - layer.y, {
			color: drawColor.value,
			size: brushSize.value,
			erase: tool.value === 'eraser',
			mirrorX: mirrorX.value,
			pixelMode: pixelMode.value,
		});
		lastPt = pt;
		recompose();
	}
}

function onPointerUp(ev: PointerEvent) {
	if (activePointerId !== ev.pointerId) return;
	const stage = stageCanvasEl.value;
	if (stage?.hasPointerCapture(ev.pointerId)) {
		stage.releasePointerCapture(ev.pointerId);
	}
	activePointerId = null;
	lastPt = null;
	shapeLayerId = null;
	shapeOrigin = null;
	dragStartLayerPos = null;
}

watch(() => layers.value, () => {
	syncRasterBuffersFromLayers();
});

onMounted(() => {
	syncRasterBuffersFromLayers();
});
</script>

<style lang="scss" module>
.topBar {
	display: flex;
	align-items: flex-end;
	gap: 8px;
	flex-wrap: wrap;
}

.templateSelect {
	flex: 1;
	min-width: 200px;
}

.toolbar {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
}

.divider {
	width: 1px;
	height: 20px;
	background: var(--MI_THEME-divider);
	margin: 0 2px;
}

.toolOptions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 12px;
}

.colorField {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	font-size: 0.85em;
	cursor: pointer;
}

.colorInput {
	width: 32px;
	height: 26px;
	padding: 2px;
	border: 1px solid var(--MI_THEME-divider);
	border-radius: 6px;
	background: var(--MI_THEME-bg);
	cursor: pointer;
}

.brushRange {
	min-width: 140px;
	flex: 1;
}

.shapeSelect {
	min-width: 140px;
}

.zoomGroup {
	display: flex;
	align-items: center;
	gap: 4px;
	margin-left: auto;
}

.stageWrap {
	display: flex;
	justify-content: center;
	background: var(--MI_THEME-bg);
	border-radius: var(--MI-radius);
	padding: 12px;
	border: 1px solid var(--MI_THEME-divider);
}

.stageScroll {
	max-width: 100%;
	max-height: 360px;
	overflow: auto;
}

.canvasFrame {
	position: relative;
	background-image:
		linear-gradient(45deg, rgb(128 128 128 / 14%) 25%, transparent 25%),
		linear-gradient(-45deg, rgb(128 128 128 / 14%) 25%, transparent 25%),
		linear-gradient(45deg, transparent 75%, rgb(128 128 128 / 14%) 75%),
		linear-gradient(-45deg, transparent 75%, rgb(128 128 128 / 14%) 75%);
	background-size: 16px 16px;
	background-position: 0 0, 0 8px, 8px -8px, -8px 0;
	border-radius: 8px;
	overflow: hidden;
	touch-action: none;
}

.stageCanvas {
	width: 100%;
	height: 100%;
	display: block;
	cursor: crosshair;
	image-rendering: pixelated;
}

.gridOverlay {
	position: absolute;
	inset: 0;
	pointer-events: none;
	background-image:
		linear-gradient(to right, rgb(128 128 128 / 25%) 1px, transparent 1px),
		linear-gradient(to bottom, rgb(128 128 128 / 25%) 1px, transparent 1px);
}

.selectionBox {
	position: absolute;
	border: 2px dashed var(--MI_THEME-accent);
	pointer-events: none;
	box-sizing: border-box;
}
</style>
