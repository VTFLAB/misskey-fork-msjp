<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<div>
		<div :class="$style.sectionLabel">{{ i18n.ts._emojiMaker.partsPresets }}</div>
		<div :class="$style.presetRow">
			<MkButton
				v-for="preset in PARTS_PRESETS"
				:key="preset.id"
				small
				rounded
				@click="applyPreset(preset)"
			>
				{{ preset.label }}
			</MkButton>
		</div>
	</div>

	<div :class="$style.categoryTabs">
		<MkButton
			v-for="cat in categories"
			:key="cat.key"
			small
			:primary="activeCategory === cat.key"
			@click="activeCategory = cat.key"
		>
			{{ cat.label }}
		</MkButton>
	</div>

	<div :class="$style.sectionLabel">{{ i18n.ts._emojiMaker.partsAddHint }}</div>
	<div :class="$style.paletteGrid">
		<button
			v-for="def in filteredDefinitions"
			:key="def.id"
			type="button"
			class="_button"
			:class="$style.partTile"
			@click="addOrReplacePart(def)"
		>
			<canvas :ref="(el) => drawThumb(el as HTMLCanvasElement | null, def)" width="64" height="64" :class="$style.partThumb"></canvas>
			<span :class="$style.partLabel">{{ def.label }}</span>
		</button>
	</div>

	<div>
		<div :class="$style.listHeader">
			<span :class="$style.sectionLabel">{{ i18n.ts._emojiMaker.partsLayerList }}</span>
			<MkButton small primary @click="emit('convertToDraw')">
				<i class="ti ti-layers-intersect"></i> {{ i18n.ts._emojiMaker.partsToDraw }}
			</MkButton>
		</div>
		<div :class="$style.activeList">
			<div
				v-for="(part, idx) in model"
				:key="part.id"
				:class="[$style.activeRow, { [$style.activeSelected]: selectedPartId === part.id }]"
				@click="selectedPartId = part.id"
			>
				<button type="button" class="_button" :aria-label="part.partId" @click.stop="part.visible = !part.visible">
					<i :class="part.visible ? 'ti ti-eye' : 'ti ti-eye-off'"></i>
				</button>
				<span :class="$style.activeName">{{ getPartLabel(part) }}</span>
				<div :class="$style.activeActions">
					<button type="button" class="_button" :disabled="idx === model.length - 1" @click.stop="movePart(idx, 1)"><i class="ti ti-arrow-up"></i></button>
					<button type="button" class="_button" :disabled="idx === 0" @click.stop="movePart(idx, -1)"><i class="ti ti-arrow-down"></i></button>
					<button type="button" class="_button" @click.stop="removePart(part.id)"><i class="ti ti-trash"></i></button>
				</div>
			</div>
		</div>
	</div>

	<div v-if="selectedPart" class="_panel _gaps_s" :class="$style.inspector">
		<div :class="$style.sectionLabel">{{ i18n.ts._emojiMaker.partsSelected }}: {{ getPartLabel(selectedPart) }}</div>

		<MkInput
			v-if="selectedPart.category === 'text'"
			:modelValue="selectedPart.text ?? ''"
			@update:modelValue="(v) => { if (selectedPart) selectedPart.text = v ?? ''; }"
		>
			<template #label>{{ i18n.ts._emojiMaker.partsStampText }}</template>
		</MkInput>

		<div :class="$style.colorRow">
			<label :class="$style.colorField">
				<span>{{ i18n.ts._emojiMaker.partsColorMain }}</span>
				<input v-model="selectedPart.color" type="color" :class="$style.colorInput"/>
			</label>
			<label :class="$style.colorField">
				<span>{{ i18n.ts._emojiMaker.partsColorSub }}</span>
				<input v-model="selectedPart.secondaryColor" type="color" :class="$style.colorInput"/>
			</label>
			<label :class="$style.colorField">
				<span>{{ i18n.ts._emojiMaker.partsColorStroke }}</span>
				<input v-model="selectedPart.strokeColor" type="color" :class="$style.colorInput"/>
			</label>
			<MkSwitch v-model="selectedPart.flipX">
				<template #label>{{ i18n.ts._emojiMaker.flipX }}</template>
			</MkSwitch>
		</div>

		<div :class="$style.grid2">
			<MkRange v-model="selectedPart.x" :min="0" :max="256" :step="2">
				<template #label>{{ i18n.ts._emojiMaker.offsetX }}</template>
			</MkRange>
			<MkRange v-model="selectedPart.y" :min="0" :max="256" :step="2">
				<template #label>{{ i18n.ts._emojiMaker.offsetY }}</template>
			</MkRange>
		</div>

		<div :class="$style.grid2">
			<MkRange v-model="selectedPart.scaleX" :min="0.3" :max="2" :step="0.05" @update:modelValue="(v) => { if (selectedPart) selectedPart.scaleY = v; }">
				<template #label>{{ i18n.ts._emojiMaker.scale }}</template>
			</MkRange>
			<MkRange v-model="selectedPart.rotation" :min="-180" :max="180" :step="5">
				<template #label>{{ i18n.ts._emojiMaker.rotation }}</template>
			</MkRange>
		</div>
	</div>
</div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkRange from '@/components/MkRange.vue';
import { i18n } from '@/i18n.js';
import {
	createPartInstance,
	PART_DEFINITIONS,
	PART_MAP,
	PARTS_PRESETS,
	renderPart,
} from '@/utility/emoji-maker/parts-catalog.js';
import type {
	PartDefinition,
	PartsPreset,
} from '@/utility/emoji-maker/parts-catalog.js';
import type { PartCategory, PartInstance } from '@/utility/emoji-maker/types.js';

const model = defineModel<PartInstance[]>({ required: true });

const emit = defineEmits<{
	(ev: 'convertToDraw'): void;
}>();

const activeCategory = ref<PartCategory>('base');
const selectedPartId = ref<string | null>(model.value[0]?.id ?? null);

const categories = computed(() => [
	{ key: 'base' as const, label: i18n.ts._emojiMaker.partCategoryBase },
	{ key: 'eyes' as const, label: i18n.ts._emojiMaker.partCategoryEyes },
	{ key: 'mouth' as const, label: i18n.ts._emojiMaker.partCategoryMouth },
	{ key: 'brows' as const, label: i18n.ts._emojiMaker.partCategoryBrows },
	{ key: 'cheeks_fx' as const, label: i18n.ts._emojiMaker.partCategoryCheeksFx },
	{ key: 'accessories' as const, label: i18n.ts._emojiMaker.partCategoryAccessories },
	{ key: 'text' as const, label: i18n.ts._emojiMaker.partCategoryText },
]);

const filteredDefinitions = computed(() =>
	PART_DEFINITIONS.filter(d => d.category === activeCategory.value),
);

const selectedPart = computed(() =>
	model.value.find(p => p.id === selectedPartId.value) ?? null,
);

function getPartLabel(part: PartInstance): string {
	if (part.category === 'text' && part.text) return `${part.text}`;
	return PART_MAP.get(part.partId)?.label ?? part.partId;
}

function drawThumb(canvas: HTMLCanvasElement | null, def: PartDefinition) {
	if (!canvas) return;
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	ctx.clearRect(0, 0, canvas.width, canvas.height);
	const sample = createPartInstance(def.id, { x: 128, y: 128 });
	ctx.save();
	ctx.scale(canvas.width / 256, canvas.height / 256);
	renderPart(ctx, sample);
	ctx.restore();
}

function applyPreset(preset: PartsPreset) {
	model.value = preset.parts.map(p => ({ ...p, id: `p_${Math.random().toString(36).slice(2, 10)}` }));
	selectedPartId.value = model.value[0]?.id ?? null;
}

function addOrReplacePart(def: PartDefinition) {
	const singleSlotCategories: PartCategory[] = ['base', 'eyes', 'mouth', 'brows'];
	if (singleSlotCategories.includes(def.category)) {
		const existingIdx = model.value.findIndex(p => p.category === def.category);
		const instance = createPartInstance(def.id);
		if (existingIdx >= 0) {
			const next = [...model.value];
			next[existingIdx] = instance;
			model.value = next;
		} else if (def.category === 'base') {
			model.value = [instance, ...model.value];
		} else {
			model.value = [...model.value, instance];
		}
		selectedPartId.value = instance.id;
		return;
	}
	const instance = createPartInstance(def.id);
	model.value = [...model.value, instance];
	selectedPartId.value = instance.id;
}

function movePart(idx: number, delta: number) {
	const nextIdx = idx + delta;
	if (nextIdx < 0 || nextIdx >= model.value.length) return;
	const next = [...model.value];
	const [item] = next.splice(idx, 1);
	next.splice(nextIdx, 0, item);
	model.value = next;
}

function removePart(id: string) {
	model.value = model.value.filter(p => p.id !== id);
	if (selectedPartId.value === id) {
		selectedPartId.value = model.value[0]?.id ?? null;
	}
}
</script>

<style lang="scss" module>
.sectionLabel {
	font-size: 0.85em;
	opacity: 0.78;
}

.presetRow,
.categoryTabs {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.paletteGrid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
	gap: 8px;
}

.partTile {
	display: flex;
	flex-direction: column;
	align-items: center;
	gap: 4px;
	padding: 8px 6px;
	border: 1px solid var(--MI_THEME-divider);
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-bg);
	transition: border-color 0.12s ease;

	&:hover {
		border-color: var(--MI_THEME-accent);
	}
}

.partThumb {
	width: 48px;
	height: 48px;
}

.partLabel {
	font-size: 0.76em;
	text-align: center;
	line-height: 1.2;
}

.listHeader {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 8px;
	margin-bottom: 6px;
}

.activeList {
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.activeRow {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 6px 10px;
	border-radius: 8px;
	background: var(--MI_THEME-bg);
	border: 1px solid transparent;
	cursor: pointer;
}

.activeSelected {
	border-color: var(--MI_THEME-accent);
}

.activeName {
	flex: 1;
	min-width: 0;
	font-size: 0.88em;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.activeActions {
	display: flex;
	gap: 4px;
}

.inspector {
	padding: 12px;
}

.grid2 {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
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
	gap: 6px;
	font-size: 0.85em;
	cursor: pointer;
}

.colorInput {
	width: 30px;
	height: 26px;
	padding: 2px;
	border: 1px solid var(--MI_THEME-divider);
	border-radius: 6px;
	background: var(--MI_THEME-bg);
	cursor: pointer;
}
</style>
