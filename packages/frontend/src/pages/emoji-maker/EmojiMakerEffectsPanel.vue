<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_gaps_s">
	<div>
		<div :class="$style.sectionTitle">{{ i18n.ts._emojiMaker.animationType }}</div>
		<div :class="$style.animGrid">
			<MkButton
				v-for="item in animOptions"
				:key="item.value"
				small
				:primary="animation.type === item.value"
				@click="animation.type = item.value"
			>
				{{ item.label }}
			</MkButton>
		</div>
	</div>

	<div v-if="animation.type !== 'none' || effects.speedlinesEnabled || effects.sparkleEnabled || effects.glitchEnabled" :class="$style.grid3">
		<MkRange v-model="animation.fps" :min="6" :max="24" :step="1">
			<template #label>{{ i18n.ts._emojiMaker.animFps }}</template>
		</MkRange>
		<MkRange v-model="animation.frames" :min="6" :max="24" :step="1">
			<template #label>{{ i18n.ts._emojiMaker.animFrames }}</template>
		</MkRange>
		<MkRange v-model="animation.intensity" :min="0.3" :max="2" :step="0.1">
			<template #label>{{ i18n.ts._emojiMaker.animIntensity }}</template>
		</MkRange>
	</div>

	<div :class="$style.grid2">
		<MkSelect v-model="animation.background" :items="bgItems">
			<template #label>{{ i18n.ts._emojiMaker.bgType }}</template>
		</MkSelect>
		<label v-if="animation.background === 'solid'" :class="$style.colorField">
			<span>{{ i18n.ts._emojiMaker.bgColor }}</span>
			<input v-model="animation.backgroundColor" type="color" :class="$style.colorInput"/>
		</label>
	</div>

	<MkFolder :defaultOpen="false">
		<template #icon><i class="ti ti-wand"></i></template>
		<template #label>{{ i18n.ts._emojiMaker.animationTitle }}</template>
		<div class="_gaps_s">
			<div :class="$style.effectRow">
				<MkSwitch v-model="effects.outlineEnabled">
					<template #label>{{ i18n.ts._emojiMaker.effectOutline }}</template>
				</MkSwitch>
				<template v-if="effects.outlineEnabled">
					<input v-model="effects.outlineColor" type="color" :class="$style.colorInput"/>
					<MkRange v-model="effects.outlineWidth" :min="2" :max="16" :step="1" :class="$style.inlineRange">
						<template #label>{{ i18n.ts._emojiMaker.effectOutlineWidth }}</template>
					</MkRange>
				</template>
			</div>

			<div :class="$style.effectRow">
				<MkSwitch v-model="effects.shadowEnabled">
					<template #label>{{ i18n.ts._emojiMaker.effectShadow }}</template>
				</MkSwitch>
				<input v-if="effects.shadowEnabled" v-model="effects.shadowColor" type="color" :class="$style.colorInput"/>
			</div>

			<div :class="$style.effectRow">
				<MkSwitch v-model="effects.speedlinesEnabled">
					<template #label>{{ i18n.ts._emojiMaker.effectSpeedlines }}</template>
				</MkSwitch>
				<input v-if="effects.speedlinesEnabled" v-model="effects.speedlinesColor" type="color" :class="$style.colorInput"/>
			</div>

			<div :class="$style.effectRow">
				<MkSwitch v-model="effects.sparkleEnabled">
					<template #label>{{ i18n.ts._emojiMaker.effectSparkle }}</template>
				</MkSwitch>
				<input v-if="effects.sparkleEnabled" v-model="effects.sparkleColor" type="color" :class="$style.colorInput"/>
			</div>

			<div :class="$style.effectRow">
				<MkSwitch v-model="effects.neonEnabled">
					<template #label>{{ i18n.ts._emojiMaker.effectNeon }}</template>
				</MkSwitch>
				<input v-if="effects.neonEnabled" v-model="effects.neonColor" type="color" :class="$style.colorInput"/>
			</div>

			<MkSwitch v-model="effects.glitchEnabled">
				<template #label>{{ i18n.ts._emojiMaker.effectGlitch }}</template>
			</MkSwitch>

			<div :class="$style.grid2">
				<MkRange v-model="effects.pixelateLevel" :min="0" :max="16" :step="2">
					<template #label>{{ i18n.ts._emojiMaker.effectPixelate }}</template>
				</MkRange>
				<MkRange v-model="effects.hueShift" :min="-180" :max="180" :step="15">
					<template #label>{{ i18n.ts._emojiMaker.effectHueShift }}</template>
				</MkRange>
			</div>

			<MkSelect v-model="effects.colorFilter" :items="colorFilterItems">
				<template #label>{{ i18n.ts._emojiMaker.effectColorFilter }}</template>
			</MkSelect>
		</div>
	</MkFolder>

	<div :class="$style.grid2">
		<MkSelect v-model="exportFormat" :items="formatItems">
			<template #label>{{ i18n.ts._emojiMaker.exportFormat }}</template>
		</MkSelect>
		<MkSelect v-model="exportSize" :items="sizeItems">
			<template #label>{{ i18n.ts._emojiMaker.exportSize }}</template>
		</MkSelect>
	</div>
</div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkRange from '@/components/MkRange.vue';
import MkFolder from '@/components/MkFolder.vue';
import { i18n } from '@/i18n.js';
import type { AnimationConfig, AnimationType, EffectConfig, ExportFormat, ExportSize } from '@/utility/emoji-maker/types.js';

const animation = defineModel<AnimationConfig>('animation', { required: true });
const effects = defineModel<EffectConfig>('effects', { required: true });
const exportFormat = defineModel<ExportFormat>('exportFormat', { required: true });
const exportSize = defineModel<ExportSize>('exportSize', { required: true });

const animOptions = computed(() => [
	{ value: 'none' as AnimationType, label: i18n.ts._emojiMaker.animNone },
	{ value: 'bounce' as AnimationType, label: i18n.ts._emojiMaker.animBounce },
	{ value: 'jump' as AnimationType, label: i18n.ts._emojiMaker.animJump },
	{ value: 'shake' as AnimationType, label: i18n.ts._emojiMaker.animShake },
	{ value: 'vibrate' as AnimationType, label: i18n.ts._emojiMaker.animVibrate },
	{ value: 'spin' as AnimationType, label: i18n.ts._emojiMaker.animSpin },
	{ value: 'spin-reverse' as AnimationType, label: i18n.ts._emojiMaker.animSpinReverse },
	{ value: 'wobble' as AnimationType, label: i18n.ts._emojiMaker.animWobble },
	{ value: 'pulse' as AnimationType, label: i18n.ts._emojiMaker.animPulse },
	{ value: 'jelly' as AnimationType, label: i18n.ts._emojiMaker.animJelly },
	{ value: 'slide-left' as AnimationType, label: i18n.ts._emojiMaker.animSlideLeft },
	{ value: 'slide-up' as AnimationType, label: i18n.ts._emojiMaker.animSlideUp },
	{ value: 'rainbow' as AnimationType, label: i18n.ts._emojiMaker.animRainbow },
	{ value: 'blink' as AnimationType, label: i18n.ts._emojiMaker.animBlink },
	{ value: 'wave' as AnimationType, label: i18n.ts._emojiMaker.animWave },
	{ value: 'flip-x' as AnimationType, label: i18n.ts._emojiMaker.animFlipX },
	{ value: 'pop' as AnimationType, label: i18n.ts._emojiMaker.animPop },
]);

const bgItems = computed(() => [
	{ label: i18n.ts._emojiMaker.bgTransparent, value: 'transparent' as const },
	{ label: i18n.ts._emojiMaker.bgSolid, value: 'solid' as const },
]);

const colorFilterItems = computed(() => [
	{ label: i18n.ts._emojiMaker.colorNone, value: 'none' as const },
	{ label: i18n.ts._emojiMaker.colorMono, value: 'mono' as const },
	{ label: i18n.ts._emojiMaker.colorSepia, value: 'sepia' as const },
]);

const formatItems = [
	{ label: 'PNG (静止画)', value: 'png' as ExportFormat },
	{ label: 'WebP (静止画・高圧縮)', value: 'webp' as ExportFormat },
	{ label: 'APNG (アニメ透過PNG)', value: 'apng' as ExportFormat },
	{ label: 'GIF (アニメGIF)', value: 'gif' as ExportFormat },
];

const sizeItems = [
	{ label: '128 x 128 px', value: 128 as ExportSize },
	{ label: '256 x 256 px', value: 256 as ExportSize },
];
</script>

<style lang="scss" module>
.sectionTitle {
	font-size: 0.85em;
	opacity: 0.78;
	margin-bottom: 6px;
}

.animGrid {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.grid2 {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
	gap: 10px;
}

.grid3 {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
	gap: 10px;
}

.effectRow {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 10px;
}

.inlineRange {
	flex: 1;
	min-width: 140px;
}

.colorField {
	display: inline-flex;
	align-items: center;
	gap: 8px;
	font-size: 0.85em;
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
