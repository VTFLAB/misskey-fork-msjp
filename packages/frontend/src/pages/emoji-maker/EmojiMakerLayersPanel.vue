<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<div :class="$style.headerRow">
		<span :class="$style.title">{{ i18n.ts._emojiMaker.layersTitle }}</span>
		<div :class="$style.headerBtns">
			<MkButton small @click="emit('addRaster')"><i class="ti ti-plus"></i> {{ i18n.ts._emojiMaker.layerAddRaster }}</MkButton>
			<MkButton small @click="emit('addText')"><i class="ti ti-letter-t"></i> {{ i18n.ts._emojiMaker.layerAddText }}</MkButton>
		</div>
	</div>

	<div :class="$style.list">
		<div
			v-for="entry in reversedLayers"
			:key="entry.layer.id"
			:class="[$style.item, { [$style.selected]: selectedLayerId === entry.layer.id }]"
			@click="emit('select', entry.layer.id)"
		>
			<button type="button" class="_button" :aria-label="entry.layer.name" @click.stop="toggleVisible(entry.layer)">
				<i :class="entry.layer.visible ? 'ti ti-eye' : 'ti ti-eye-off'"></i>
			</button>
			<button type="button" class="_button" :aria-label="entry.layer.name" @click.stop="toggleLock(entry.layer)">
				<i :class="entry.layer.locked ? 'ti ti-lock' : 'ti ti-lock-open'"></i>
			</button>
			<span :class="$style.kindIcon">
				<i v-if="entry.layer.kind === 'raster'" class="ti ti-brush"></i>
				<i v-else-if="entry.layer.kind === 'shape'" class="ti ti-shapes"></i>
				<i v-else class="ti ti-letter-t"></i>
			</span>
			<span :class="$style.name">{{ entry.layer.name }}</span>
			<div :class="$style.rowActions">
				<button type="button" class="_button" :disabled="entry.index === layers.length - 1" @click.stop="emit('move', entry.index, 1)">
					<i class="ti ti-arrow-up"></i>
				</button>
				<button type="button" class="_button" :disabled="entry.index === 0" @click.stop="emit('move', entry.index, -1)">
					<i class="ti ti-arrow-down"></i>
				</button>
				<button type="button" class="_button" @click.stop="emit('duplicate', entry.layer.id)">
					<i class="ti ti-copy"></i>
				</button>
				<button type="button" class="_button" :disabled="layers.length <= 1" @click.stop="emit('remove', entry.layer.id)">
					<i class="ti ti-trash"></i>
				</button>
			</div>
		</div>
	</div>

	<div v-if="selectedLayer" class="_panel _gaps_s" :class="$style.inspector">
		<MkInput
			:modelValue="selectedLayer.name"
			@update:modelValue="(v) => { selectedLayer!.name = v; emit('changed'); }"
		>
			<template #label>{{ i18n.ts.name }}</template>
		</MkInput>

		<div :class="$style.grid2">
			<MkRange
				:modelValue="Math.round(selectedLayer.opacity * 100)"
				:min="0"
				:max="100"
				:step="5"
				@update:modelValue="(v) => { selectedLayer!.opacity = v / 100; emit('changed'); }"
			>
				<template #label>{{ i18n.ts._emojiMaker.layerOpacity }}</template>
			</MkRange>

			<MkSelect
				:modelValue="selectedLayer.blendMode"
				:items="blendItems"
				@update:modelValue="(v) => { selectedLayer!.blendMode = v; emit('changed'); }"
			>
				<template #label>{{ i18n.ts._emojiMaker.layerBlendMode }}</template>
			</MkSelect>
		</div>

		<template v-if="selectedLayer.kind === 'text'">
			<MkTextarea
				:modelValue="selectedLayer.text"
				@update:modelValue="(v) => { if (selectedLayer?.kind === 'text') { selectedLayer.text = v; emit('changed'); } }"
			>
				<template #label>{{ i18n.ts._emojiMaker.textLabel }}</template>
			</MkTextarea>
			<div :class="$style.grid2">
				<MkRange
					:modelValue="selectedLayer.fontSize"
					:min="14"
					:max="140"
					:step="2"
					@update:modelValue="(v) => { if (selectedLayer?.kind === 'text') { selectedLayer.fontSize = v; emit('changed'); } }"
				>
					<template #label>{{ i18n.ts.size }}</template>
				</MkRange>
				<MkRange
					:modelValue="selectedLayer.strokeWidth"
					:min="0"
					:max="20"
					:step="1"
					@update:modelValue="(v) => { if (selectedLayer?.kind === 'text') { selectedLayer.strokeWidth = v; emit('changed'); } }"
				>
					<template #label>{{ i18n.ts._emojiMaker.strokeWidth }}</template>
				</MkRange>
			</div>
			<div :class="$style.colorRow">
				<label :class="$style.colorField">
					<span>{{ i18n.ts._emojiMaker.fillColor }}</span>
					<input
						type="color"
						:value="selectedLayer.color"
						:class="$style.colorInput"
						@input="(e) => { if (selectedLayer?.kind === 'text') { selectedLayer.color = (e.target as HTMLInputElement).value; emit('changed'); } }"
					/>
				</label>
				<label :class="$style.colorField">
					<span>{{ i18n.ts._emojiMaker.strokeColor }}</span>
					<input
						type="color"
						:value="selectedLayer.strokeColor"
						:class="$style.colorInput"
						@input="(e) => { if (selectedLayer?.kind === 'text') { selectedLayer.strokeColor = (e.target as HTMLInputElement).value; emit('changed'); } }"
					/>
				</label>
			</div>
		</template>

		<template v-if="selectedLayer.kind === 'shape'">
			<div :class="$style.colorRow">
				<MkSwitch
					:modelValue="selectedLayer.fillEnabled"
					@update:modelValue="(v) => { if (selectedLayer?.kind === 'shape') { selectedLayer.fillEnabled = v; emit('changed'); } }"
				>
					<template #label>{{ i18n.ts._emojiMaker.drawFillEnabled }}</template>
				</MkSwitch>
				<label v-if="selectedLayer.fillEnabled" :class="$style.colorField">
					<span>{{ i18n.ts._emojiMaker.fillColor }}</span>
					<input
						type="color"
						:value="selectedLayer.fillColor"
						:class="$style.colorInput"
						@input="(e) => { if (selectedLayer?.kind === 'shape') { selectedLayer.fillColor = (e.target as HTMLInputElement).value; emit('changed'); } }"
					/>
				</label>
				<label :class="$style.colorField">
					<span>{{ i18n.ts._emojiMaker.drawStrokeColor }}</span>
					<input
						type="color"
						:value="selectedLayer.strokeColor"
						:class="$style.colorInput"
						@input="(e) => { if (selectedLayer?.kind === 'shape') { selectedLayer.strokeColor = (e.target as HTMLInputElement).value; emit('changed'); } }"
					/>
				</label>
			</div>
			<MkRange
				:modelValue="selectedLayer.strokeWidth"
				:min="0"
				:max="20"
				:step="1"
				@update:modelValue="(v) => { if (selectedLayer?.kind === 'shape') { selectedLayer.strokeWidth = v; emit('changed'); } }"
			>
				<template #label>{{ i18n.ts._emojiMaker.drawStrokeWidth }}</template>
			</MkRange>
		</template>

		<div class="_buttons">
			<MkButton
				v-if="selectedLayer.kind !== 'raster'"
				small
				@click="emit('rasterize', selectedLayer.id)"
			>
				<i class="ti ti-photo"></i> {{ i18n.ts._emojiMaker.layerRasterize }}
			</MkButton>
			<MkButton
				small
				:disabled="selectedLayerIndex <= 0"
				@click="emit('mergeDown', selectedLayer.id)"
			>
				<i class="ti ti-layers-subtract"></i> {{ i18n.ts._emojiMaker.layerMergeDown }}
			</MkButton>
		</div>
	</div>
</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkRange from '@/components/MkRange.vue';
import { i18n } from '@/i18n.js';
import type { BlendMode, DrawLayer } from '@/utility/emoji-maker/types.js';

const props = defineProps<{
	layers: DrawLayer[];
	selectedLayerId: string | null;
}>();

const emit = defineEmits<{
	(ev: 'select', id: string): void;
	(ev: 'addRaster'): void;
	(ev: 'addText'): void;
	(ev: 'duplicate', id: string): void;
	(ev: 'remove', id: string): void;
	(ev: 'move', index: number, delta: number): void;
	(ev: 'mergeDown', id: string): void;
	(ev: 'rasterize', id: string): void;
	(ev: 'changed'): void;
}>();

const reversedLayers = computed(() =>
	props.layers
		.map((layer, index) => ({ layer, index }))
		.reverse(),
);

const selectedLayerIndex = computed(() =>
	props.layers.findIndex(l => l.id === props.selectedLayerId),
);

const selectedLayer = computed(() =>
	selectedLayerIndex.value >= 0 ? props.layers[selectedLayerIndex.value] : null,
);

const blendItems = computed(() => [
	{ label: i18n.ts._emojiMaker.blendNormal, value: 'source-over' as BlendMode },
	{ label: i18n.ts._emojiMaker.blendMultiply, value: 'multiply' as BlendMode },
	{ label: i18n.ts._emojiMaker.blendScreen, value: 'screen' as BlendMode },
	{ label: i18n.ts._emojiMaker.blendOverlay, value: 'overlay' as BlendMode },
]);

function toggleVisible(layer: DrawLayer) {
	layer.visible = !layer.visible;
	emit('changed');
}

function toggleLock(layer: DrawLayer) {
	layer.locked = !layer.locked;
	emit('changed');
}
</script>

<style lang="scss" module>
.headerRow {
	display: flex;
	align-items: center;
	justify-content: space-between;
	flex-wrap: wrap;
	gap: 8px;
}

.title {
	font-weight: 700;
	font-size: 0.92em;
}

.headerBtns {
	display: flex;
	gap: 6px;
}

.list {
	display: flex;
	flex-direction: column;
	gap: 4px;
	max-height: 220px;
	overflow-y: auto;
}

.item {
	display: flex;
	align-items: center;
	gap: 6px;
	padding: 6px 8px;
	border-radius: 8px;
	background: var(--MI_THEME-bg);
	border: 1px solid transparent;
	cursor: pointer;
}

.selected {
	border-color: var(--MI_THEME-accent);
}

.kindIcon {
	opacity: 0.72;
	font-size: 0.95em;
}

.name {
	flex: 1;
	min-width: 0;
	font-size: 0.86em;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.rowActions {
	display: flex;
	gap: 2px;
}

.inspector {
	padding: 10px;
}

.grid2 {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
	gap: 10px;
}

.colorRow {
	display: flex;
	flex-wrap: wrap;
	gap: 10px;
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
	height: 24px;
	padding: 2px;
	border: 1px solid var(--MI_THEME-divider);
	border-radius: 6px;
	background: var(--MI_THEME-bg);
	cursor: pointer;
}
</style>
