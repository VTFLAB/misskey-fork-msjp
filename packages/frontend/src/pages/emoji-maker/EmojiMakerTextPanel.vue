<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<div>
		<div :class="$style.sectionLabel">{{ i18n.ts._emojiMaker.textPresets }}</div>
		<div :class="$style.presetRow">
			<MkButton
				v-for="preset in TEXT_PRESETS"
				:key="preset.label"
				small
				rounded
				@click="applyPreset(preset)"
			>
				{{ preset.label }}
			</MkButton>
		</div>
	</div>

	<MkTextarea v-model="model.text" :placeholder="i18n.ts._emojiMaker.textLabel">
		<template #label>{{ i18n.ts._emojiMaker.textLabel }}</template>
	</MkTextarea>

	<div :class="$style.grid2">
		<MkSelect v-model="model.fontFamily" :items="fontFamilyItems">
			<template #label>{{ i18n.ts._emojiMaker.fontFamily }}</template>
		</MkSelect>
		<MkSelect v-model="model.fontWeight" :items="fontWeightItems">
			<template #label>{{ i18n.ts._emojiMaker.fontWeight }}</template>
		</MkSelect>
	</div>

	<div :class="$style.grid2">
		<MkSelect v-model="model.fitMode" :items="fitModeItems">
			<template #label>{{ i18n.ts._emojiMaker.fitMode }}</template>
		</MkSelect>
		<MkSelect v-model="model.align" :items="alignItems">
			<template #label>{{ i18n.ts._emojiMaker.align }}</template>
		</MkSelect>
	</div>

	<div :class="$style.switchRow">
		<MkSwitch v-model="model.vertical">
			<template #label>{{ i18n.ts._emojiMaker.verticalText }}</template>
		</MkSwitch>
		<MkSwitch v-model="model.italic">
			<template #label>{{ i18n.ts._emojiMaker.italic }}</template>
		</MkSwitch>
	</div>

	<div :class="$style.grid2">
		<MkSelect v-model="model.fillType" :items="fillTypeItems">
			<template #label>{{ i18n.ts._emojiMaker.fillType }}</template>
		</MkSelect>
		<MkSelect v-model="model.bgType" :items="bgTypeItems">
			<template #label>{{ i18n.ts._emojiMaker.bgType }}</template>
		</MkSelect>
	</div>

	<div :class="$style.colorRow">
		<label v-if="model.fillType !== 'rainbow'" :class="$style.colorField">
			<span>{{ i18n.ts._emojiMaker.fillColor }}</span>
			<input v-model="model.fillColor" type="color" :class="$style.colorInput"/>
		</label>
		<label v-if="model.fillType === 'gradient'" :class="$style.colorField">
			<span>{{ i18n.ts._emojiMaker.fillColor2 }}</span>
			<input v-model="model.fillColor2" type="color" :class="$style.colorInput"/>
		</label>
		<label :class="$style.colorField">
			<span>{{ i18n.ts._emojiMaker.strokeColor }}</span>
			<input v-model="model.strokeColor" type="color" :class="$style.colorInput"/>
		</label>
		<label v-if="model.stroke2Width > 0" :class="$style.colorField">
			<span>{{ i18n.ts._emojiMaker.stroke2Color }}</span>
			<input v-model="model.stroke2Color" type="color" :class="$style.colorInput"/>
		</label>
		<label v-if="model.bgType !== 'transparent'" :class="$style.colorField">
			<span>{{ i18n.ts._emojiMaker.bgColor }}</span>
			<input v-model="model.bgColor" type="color" :class="$style.colorInput"/>
		</label>
	</div>

	<MkRange v-if="model.fillType === 'gradient'" v-model="model.gradientAngle" :min="0" :max="360" :step="15">
		<template #label>{{ i18n.ts._emojiMaker.gradientAngle }}</template>
	</MkRange>

	<div :class="$style.grid2">
		<MkRange v-model="model.strokeWidth" :min="0" :max="24" :step="1">
			<template #label>{{ i18n.ts._emojiMaker.strokeWidth }}</template>
		</MkRange>
		<MkRange v-model="model.stroke2Width" :min="0" :max="16" :step="1">
			<template #label>{{ i18n.ts._emojiMaker.stroke2Width }}</template>
		</MkRange>
	</div>

	<div :class="$style.grid2">
		<MkRange v-model="model.lineHeight" :min="0.7" :max="1.6" :step="0.05">
			<template #label>{{ i18n.ts._emojiMaker.lineHeight }}</template>
		</MkRange>
		<MkRange v-model="model.padding" :min="4" :max="48" :step="2">
			<template #label>{{ i18n.ts._emojiMaker.padding }}</template>
		</MkRange>
	</div>

	<MkRange v-model="model.letterSpacing" :min="-10" :max="24" :step="1">
		<template #label>{{ i18n.ts._emojiMaker.letterSpacing }}</template>
	</MkRange>

	<MkSwitch v-model="model.shadowEnabled">
		<template #label>{{ i18n.ts._emojiMaker.textShadow }}</template>
	</MkSwitch>
</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkRange from '@/components/MkRange.vue';
import { i18n } from '@/i18n.js';
import { TEXT_PRESETS } from '@/utility/emoji-maker/text-renderer.js';
import type { TextConfig } from '@/utility/emoji-maker/types.js';

const model = defineModel<TextConfig>({ required: true });

const fontFamilyItems = computed(() => [
	{ label: i18n.ts._emojiMaker.fontSans, value: 'sans-serif' },
	{ label: i18n.ts._emojiMaker.fontSerif, value: 'serif' },
	{ label: i18n.ts._emojiMaker.fontMono, value: 'monospace' },
]);

const fontWeightItems = computed(() => [
	{ label: i18n.ts._emojiMaker.fontWeightNormal, value: 'normal' as const },
	{ label: i18n.ts._emojiMaker.fontWeightBold, value: 'bold' as const },
	{ label: i18n.ts._emojiMaker.fontWeightBlack, value: '900' as const },
]);

const fitModeItems = computed(() => [
	{ label: i18n.ts._emojiMaker.fitMegamoji, value: 'megamoji' as const },
	{ label: i18n.ts._emojiMaker.fitContain, value: 'contain' as const },
]);

const alignItems = computed(() => [
	{ label: i18n.ts._emojiMaker.alignLeft, value: 'left' as const },
	{ label: i18n.ts._emojiMaker.alignCenter, value: 'center' as const },
	{ label: i18n.ts._emojiMaker.alignRight, value: 'right' as const },
]);

const fillTypeItems = computed(() => [
	{ label: i18n.ts._emojiMaker.fillSolid, value: 'solid' as const },
	{ label: i18n.ts._emojiMaker.fillGradient, value: 'gradient' as const },
	{ label: i18n.ts._emojiMaker.fillRainbow, value: 'rainbow' as const },
]);

const bgTypeItems = computed(() => [
	{ label: i18n.ts._emojiMaker.bgTransparent, value: 'transparent' as const },
	{ label: i18n.ts._emojiMaker.bgSolid, value: 'solid' as const },
	{ label: i18n.ts._emojiMaker.bgRounded, value: 'rounded' as const },
]);

function applyPreset(preset: typeof TEXT_PRESETS[number]) {
	model.value.text = preset.text;
	model.value.fillColor = preset.fillColor;
	model.value.fillType = preset.fillType ?? 'solid';
	if (preset.fillColor2) {
		model.value.fillColor2 = preset.fillColor2;
	}
}
</script>

<style lang="scss" module>
.sectionLabel {
	font-size: 0.85em;
	opacity: 0.78;
	margin-bottom: 6px;
}

.presetRow {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.grid2 {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
	gap: 10px;
}

.switchRow {
	display: flex;
	flex-wrap: wrap;
	gap: 14px;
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
