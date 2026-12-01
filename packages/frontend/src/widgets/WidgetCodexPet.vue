<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkContainer
	:showHeader="widgetProps.showHeader"
	:naked="widgetProps.diorama !== 'minimal'"
	data-testid="mkw-codexPet"
	class="mkw-codexPet"
>
	<template #icon><i class="ti ti-paw"></i></template>
	<template #header>{{ activePet.displayName }}</template>

	<div
		ref="stageEl"
		:class="[
			$style.stage,
			dioramaFrameClass,
			{ [$style.animateAmbient]: prefer.s.animation },
		]"
		:style="stageStyle"
		@pointermove="onStagePointerMove"
		@pointerleave="onStagePointerLeave"
		@contextmenu.prevent.stop="openContextMenu"
	>
		<div v-if="widgetProps.diorama === 'meadow'" :class="$style.ambientSunbeam" aria-hidden="true"></div>
		<div v-else-if="widgetProps.diorama === 'starry-terrace'" :class="$style.ambientStars" aria-hidden="true"></div>
		<div v-else-if="widgetProps.diorama === 'sakura-veranda'" :class="$style.ambientPetals" aria-hidden="true"></div>

		<div :class="$style.toolbar">
			<button
				v-tooltip="i18n.ts._codexPet.petMenuPet"
				type="button"
				class="_button"
				:class="$style.toolBtn"
				:aria-label="i18n.ts._codexPet.petMenuPet"
				@click.stop="triggerPet"
			>
				<i class="ti ti-heart"></i>
			</button>
			<button
				v-tooltip="i18n.ts._codexPet.petMenuChangeDiorama"
				type="button"
				class="_button"
				:class="$style.toolBtn"
				:aria-label="i18n.ts._codexPet.petMenuChangeDiorama"
				@click.stop="openDioramaMenu"
			>
				<i class="ti ti-photo"></i>
			</button>
			<button
				v-tooltip="i18n.ts._codexPet.openSettings"
				type="button"
				class="_button"
				:class="$style.toolBtn"
				:aria-label="i18n.ts._codexPet.openSettings"
				@click.stop="openSettings"
			>
				<i class="ti ti-settings"></i>
			</button>
		</div>

		<div
			:class="$style.petAnchor"
			:style="petAnchorStyle"
		>
			<Transition
				:enterActiveClass="prefer.s.animation ? $style.bubbleEnterActive : ''"
				:leaveActiveClass="prefer.s.animation ? $style.bubbleLeaveActive : ''"
				:enterFromClass="prefer.s.animation ? $style.bubbleEnterFrom : ''"
				:leaveToClass="prefer.s.animation ? $style.bubbleLeaveTo : ''"
			>
				<div
					v-if="widgetProps.showSpeechBubble && codexPetState.settings.speechBubbleEnabled && codexPetState.currentSpeech"
					:class="$style.bubbleWrap"
				>
					<MkCodexPetBubble
						:speech="codexPetState.currentSpeech"
						@close="dismissPetSpeech"
					/>
				</div>
			</Transition>

			<div
				v-if="heartBurstKey > 0"
				:key="heartBurstKey"
				:class="$style.heartBurst"
				aria-hidden="true"
			>
				<i class="ti ti-heart-filled"></i>
			</div>

			<button
				type="button"
				class="_button"
				:class="$style.petButton"
				:aria-label="i18n.tsx._codexPet.petAriaLabel({ name: activePet.displayName })"
				@pointermove="onPetPointerMove"
				@click.stop="triggerPet"
			>
				<MkCodexPetSprite
					:src="effectiveSpriteUrl"
					:spriteVersion="effectiveSpriteVersion"
					:rowName="effectiveRowName"
					:lookDirection="effectiveLookDirection"
					:width="spriteWidth"
					:height="spriteHeight"
					@error="onSpriteError"
				/>
			</button>
		</div>

		<div :class="$style.footerBadge">
			<span>{{ activePet.displayName }}</span>
			<span :class="$style.badgeSep">·</span>
			<span>{{ dioramaLabel(widgetProps.diorama) }}</span>
		</div>
	</div>
</MkContainer>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, useCssModule, useTemplateRef, watch } from 'vue';
import MkContainer from '@/components/MkContainer.vue';
import MkCodexPetSprite from '@/components/MkCodexPetSprite.vue';
import MkCodexPetBubble from '@/components/MkCodexPetBubble.vue';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';
import { mainRouter } from '@/router.js';
import { pendingApiRequestsCount } from '@/utility/misskey-api.js';
import type { FormWithDefault, GetFormResultType } from '@/utility/form.js';
import type { MenuItem } from '@/types/menu.js';
import { useWidgetPropsManager } from './widget.js';
import type { WidgetComponentEmits, WidgetComponentExpose, WidgetComponentProps } from './widget.js';
import {
	BUILTIN_PETS,
	CANONICAL_CELL_HEIGHT,
	CANONICAL_CELL_WIDTH,
	DIORAMA_THEMES,
} from '@/utility/codex-pet/types.js';
import type { DioramaThemeId, PetRowName } from '@/utility/codex-pet/types.js';
import { computeLookDirectionWithDeadzone } from '@/utility/codex-pet/animation.js';
import {
	activeCodexPet,
	allCodexPets,
	codexPetState,
	refreshDrivePetUrl,
	updateCodexPetSettings,
} from '@/utility/codex-pet/store.js';
import {
	dismissPetSpeech,
	petTheCompanion,
	startCodexPetController,
} from '@/utility/codex-pet/controller.js';

const name = 'codexPet';

const widgetPropsDef = {
	showHeader: {
		type: 'boolean',
		label: i18n.ts._widgetOptions.showHeader,
		default: false,
	},
	diorama: {
		type: 'enum',
		label: i18n.ts._widgetOptions._codexPet.diorama,
		default: 'meadow' as DioramaThemeId,
		enum: [
			{ value: 'meadow', label: i18n.ts._widgetOptions._codexPet.dioramaMeadow },
			{ value: 'cozy-room', label: i18n.ts._widgetOptions._codexPet.dioramaCozyRoom },
			{ value: 'starry-terrace', label: i18n.ts._widgetOptions._codexPet.dioramaStarryTerrace },
			{ value: 'sakura-veranda', label: i18n.ts._widgetOptions._codexPet.dioramaSakuraVeranda },
			{ value: 'cafe', label: i18n.ts._widgetOptions._codexPet.dioramaCafe },
			{ value: 'minimal', label: i18n.ts._widgetOptions._codexPet.dioramaMinimal },
		],
	},
	height: {
		type: 'number',
		label: i18n.ts._widgetOptions.height,
		default: 220,
		step: 10,
	},
	showSpeechBubble: {
		type: 'boolean',
		label: i18n.ts._widgetOptions._codexPet.showSpeechBubble,
		default: true,
	},
} satisfies FormWithDefault;

type WidgetProps = GetFormResultType<typeof widgetPropsDef>;

const props = defineProps<WidgetComponentProps<WidgetProps>>();
const emit = defineEmits<WidgetComponentEmits<WidgetProps>>();

const { widgetProps, configure, save } = useWidgetPropsManager(
	name,
	widgetPropsDef,
	props,
	emit,
);

const $style = useCssModule();
const stageEl = useTemplateRef('stageEl');
const activePet = activeCodexPet;

function dioramaLabel(id: string): string {
	switch (id) {
		case 'meadow':
			return i18n.ts._codexPet.dioramaMeadow;
		case 'cozy-room':
			return i18n.ts._codexPet.dioramaCozyRoom;
		case 'starry-terrace':
			return i18n.ts._codexPet.dioramaStarryTerrace;
		case 'sakura-veranda':
			return i18n.ts._codexPet.dioramaSakuraVeranda;
		case 'cafe':
			return i18n.ts._codexPet.dioramaCafe;
		default:
			return i18n.ts._codexPet.dioramaMinimal;
	}
}

const currentDioramaDef = computed(() =>
	DIORAMA_THEMES.find(d => d.id === widgetProps.diorama) ?? DIORAMA_THEMES[0],
);

const dioramaFrameClass = computed(() => {
	switch (widgetProps.diorama) {
		case 'meadow':
			return $style.frameMeadow;
		case 'cozy-room':
			return $style.frameCozyRoom;
		case 'starry-terrace':
			return $style.frameStarryTerrace;
		case 'sakura-veranda':
			return $style.frameSakuraVeranda;
		case 'cafe':
			return $style.frameCafe;
		default:
			return $style.frameMinimal;
	}
});

const stageStyle = computed(() => {
	const height = Math.max(150, Math.min(420, Number(widgetProps.height) || 220));
	const bgUrl = currentDioramaDef.value.backgroundUrl;
	return {
		height: `${height}px`,
		backgroundImage: bgUrl ? `url("${bgUrl}")` : undefined,
	};
});

const fallbackToBuiltin = ref(false);
const effectiveSpriteUrl = computed(() => {
	if (fallbackToBuiltin.value) return BUILTIN_PETS[0].spriteUrl;
	return activePet.value.spriteUrl;
});
const effectiveSpriteVersion = computed<1 | 2>(() => {
	if (fallbackToBuiltin.value) return BUILTIN_PETS[0].spriteVersionNumber;
	return activePet.value.spriteVersionNumber;
});

watch(() => activePet.value.id, () => {
	fallbackToBuiltin.value = false;
});

let refreshedUrlForPetId: string | null = null;

async function onSpriteError(): Promise<void> {
	const pet = activePet.value;
	if (!pet.builtin && refreshedUrlForPetId !== pet.id) {
		refreshedUrlForPetId = pet.id;
		const refreshed = await refreshDrivePetUrl(pet);
		if (refreshed) return;
	}
	fallbackToBuiltin.value = true;
}

const spriteScale = computed(() => {
	const heightFactor = Math.min(1, (Math.max(150, Number(widgetProps.height) || 220)) / 240);
	return Math.max(0.48, Math.min(0.95, codexPetState.settings.scale * 0.85 * heightFactor));
});
const spriteWidth = computed(() => Math.round(CANONICAL_CELL_WIDTH * spriteScale.value));
const spriteHeight = computed(() => Math.round(CANONICAL_CELL_HEIGHT * spriteScale.value));

const petXRatio = ref(0.5);
const walkDirection = ref<'left' | 'right' | null>(null);
const heartBurstKey = ref(0);

const petAnchorStyle = computed(() => ({
	left: `${(petXRatio.value * 100).toFixed(2)}%`,
	bottom: `${Math.round(currentDioramaDef.value.groundRatio * 100)}%`,
}));

// Look tracking within widget stage
const pointerInStage = ref<{ x: number; y: number } | null>(null);

function onStagePointerMove(ev: PointerEvent): void {
	if (!codexPetState.settings.lookAtCursor) return;
	pointerInStage.value = { x: ev.clientX, y: ev.clientY };
}

function onStagePointerLeave(): void {
	pointerInStage.value = null;
}

// Debounced API busy state
const apiBusy = ref(false);
let apiBusyTimer: number | null = null;
watch(pendingApiRequestsCount, (count) => {
	if (count > 0 && codexPetState.settings.reactToMisskeyEvents) {
		if (apiBusyTimer == null && !apiBusy.value) {
			apiBusyTimer = window.setTimeout(() => {
				apiBusyTimer = null;
				if (pendingApiRequestsCount.value > 0) apiBusy.value = true;
			}, 300);
		}
	} else {
		if (apiBusyTimer != null) {
			window.clearTimeout(apiBusyTimer);
			apiBusyTimer = null;
		}
		apiBusy.value = false;
	}
});

const effectiveRowName = computed<PetRowName>(() => {
	if (codexPetState.transientAction) return codexPetState.transientAction;
	if (codexPetState.streamDisconnected && codexPetState.settings.reactToMisskeyEvents) return 'failed';
	if (apiBusy.value && codexPetState.settings.reactToMisskeyEvents) return 'running';
	if (walkDirection.value === 'left') return 'running-left';
	if (walkDirection.value === 'right') return 'running-right';
	return 'idle';
});

const effectiveLookDirection = computed<number | null>(() => {
	if (!codexPetState.settings.lookAtCursor || effectiveSpriteVersion.value !== 2) return null;
	if (!pointerInStage.value || !stageEl.value) return null;
	if (effectiveRowName.value !== 'idle' && effectiveRowName.value !== 'waiting') return null;

	const rect = stageEl.value.getBoundingClientRect();
	const centerX = rect.left + rect.width * petXRatio.value;
	const centerY = rect.bottom - rect.height * currentDioramaDef.value.groundRatio - spriteHeight.value * 0.52;
	return computeLookDirectionWithDeadzone(centerX, centerY, pointerInStage.value.x, pointerInStage.value.y);
});

// Autonomous wandering inside diorama ground
let wanderRaf: number | null = null;
let wanderPauseTimer: number | null = null;
let targetRatio: number | null = null;
let lastTs = 0;

function stopWander(): void {
	if (wanderRaf != null) {
		window.cancelAnimationFrame(wanderRaf);
		wanderRaf = null;
	}
	walkDirection.value = null;
	targetRatio = null;
}

function scheduleWander(): void {
	if (wanderPauseTimer != null) {
		window.clearTimeout(wanderPauseTimer);
		wanderPauseTimer = null;
	}
	if (!codexPetState.settings.wanderEnabled) return;
	wanderPauseTimer = window.setTimeout(() => {
		wanderPauseTimer = null;
		startWander();
	}, 3800 + Math.random() * 4500);
}

function startWander(): void {
	if (!codexPetState.settings.wanderEnabled || codexPetState.transientAction || codexPetState.streamDisconnected || apiBusy.value) {
		scheduleWander();
		return;
	}
	const next = 0.2 + Math.random() * 0.6;
	if (Math.abs(next - petXRatio.value) < 0.08) {
		scheduleWander();
		return;
	}
	targetRatio = next;
	walkDirection.value = next > petXRatio.value ? 'right' : 'left';
	lastTs = performance.now();
	wanderRaf = window.requestAnimationFrame(stepWander);
}

function stepWander(now: number): void {
	if (
		targetRatio == null
		|| !codexPetState.settings.wanderEnabled
		|| codexPetState.transientAction != null
		|| codexPetState.streamDisconnected
		|| apiBusy.value
	) {
		stopWander();
		if (!codexPetState.transientAction) {
			scheduleWander();
		}
		return;
	}
	const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
	lastTs = now;
	const speed = 0.14;
	const diff = targetRatio - petXRatio.value;
	if (Math.abs(diff) <= speed * dt) {
		petXRatio.value = targetRatio;
		stopWander();
		scheduleWander();
		return;
	}
	petXRatio.value += Math.sign(diff) * speed * dt;
	walkDirection.value = diff > 0 ? 'right' : 'left';
	wanderRaf = window.requestAnimationFrame(stepWander);
}

watch(() => codexPetState.settings.wanderEnabled, (enabled) => {
	stopWander();
	if (wanderPauseTimer != null) {
		window.clearTimeout(wanderPauseTimer);
		wanderPauseTimer = null;
	}
	if (enabled) scheduleWander();
}, { immediate: true });

watch(() => codexPetState.transientAction, (action) => {
	if (action != null) {
		stopWander();
		if (wanderPauseTimer != null) {
			window.clearTimeout(wanderPauseTimer);
			wanderPauseTimer = null;
		}
	} else if (codexPetState.settings.wanderEnabled) {
		scheduleWander();
	}
});

let lastRubX = 0;
let lastRubDir = 0;
let rubFlipCount = 0;
let lastRubAt = 0;

function onPetPointerMove(ev: PointerEvent): void {
	const now = Date.now();
	if (now - lastRubAt > 650) {
		rubFlipCount = 0;
		lastRubDir = 0;
		lastRubX = ev.clientX;
		lastRubAt = now;
		return;
	}
	const dx = ev.clientX - lastRubX;
	if (Math.abs(dx) >= 8) {
		const dir = Math.sign(dx);
		if (lastRubDir !== 0 && dir !== lastRubDir) {
			rubFlipCount++;
			if (rubFlipCount >= 3) {
				rubFlipCount = 0;
				triggerPet();
			}
		}
		lastRubDir = dir;
		lastRubX = ev.clientX;
		lastRubAt = now;
	}
}

function triggerPet(): void {
	stopWander();
	if (wanderPauseTimer != null) {
		window.clearTimeout(wanderPauseTimer);
		wanderPauseTimer = null;
	}
	heartBurstKey.value++;
	petTheCompanion();
}

function setDiorama(id: DioramaThemeId): void {
	widgetProps.diorama = id;
	save();
}

function openDioramaMenu(ev: MouseEvent): void {
	const items: MenuItem[] = DIORAMA_THEMES.map(theme => ({
		text: dioramaLabel(theme.id),
		icon: widgetProps.diorama === theme.id ? 'ti ti-check' : 'ti ti-photo',
		action: () => setDiorama(theme.id),
	}));
	os.popupMenu(items, ev.currentTarget ?? ev.target);
}

function openSettings(): void {
	mainRouter.push('/settings/pet');
}

function openContextMenu(ev: MouseEvent): void {
	const dioramaItems: MenuItem[] = DIORAMA_THEMES.map(theme => ({
		text: dioramaLabel(theme.id),
		icon: widgetProps.diorama === theme.id ? 'ti ti-check' : 'ti ti-photo',
		action: () => setDiorama(theme.id),
	}));

	const petItems: MenuItem[] = allCodexPets.value.map(pet => ({
		text: pet.displayName,
		icon: pet.id === activePet.value.id ? 'ti ti-check' : 'ti ti-paw',
		action: () => {
			void updateCodexPetSettings({ activePetId: pet.id });
		},
	}));

	os.popupMenu([
		{
			text: i18n.ts._codexPet.petMenuPet,
			icon: 'ti ti-heart',
			action: triggerPet,
		},
		{
			type: 'parent',
			text: i18n.ts._codexPet.petMenuChangeDiorama,
			icon: 'ti ti-photo',
			children: dioramaItems,
		},
		{
			type: 'parent',
			text: i18n.ts._codexPet.petMenuSwitch,
			icon: 'ti ti-switch-horizontal',
			children: petItems,
		},
		{ type: 'divider' },
		{
			text: i18n.ts._codexPet.petMenuOpenSettings,
			icon: 'ti ti-settings',
			action: openSettings,
		},
	], ev.currentTarget ?? ev.target);
}

onMounted(() => {
	startCodexPetController();
});

onUnmounted(() => {
	stopWander();
	if (wanderPauseTimer != null) window.clearTimeout(wanderPauseTimer);
	if (apiBusyTimer != null) window.clearTimeout(apiBusyTimer);
});

defineExpose<WidgetComponentExpose>({
	name,
	configure,
	id: props.widget ? props.widget.id : null,
});
</script>

<style lang="scss" module>
.stage {
	position: relative;
	width: 100%;
	border-radius: var(--MI-radius);
	background-size: cover;
	background-position: center bottom;
	overflow: hidden;
	user-select: none;

	&:hover .toolbar,
	&:focus-within .toolbar,
	&:hover .footerBadge {
		opacity: 1;
	}
}

/* Diorama frames intentionally use miniature wood/stone border hues independent of UI theme */
.frameMeadow {
	border: 4px solid #7d5a3c;
	box-shadow: inset 0 0 0 2px color-mix(in srgb, #e6f4d7 55%, transparent);
}

.frameCozyRoom {
	border: 4px solid #8c6443;
	box-shadow: inset 0 0 0 2px color-mix(in srgb, #fde8cc 55%, transparent);
}

.frameStarryTerrace {
	border: 4px solid #35415e;
	box-shadow: inset 0 0 0 2px color-mix(in srgb, #a9c6ff 40%, transparent);
}

.frameSakuraVeranda {
	border: 4px solid #5c3a2b;
	box-shadow: inset 0 0 0 2px color-mix(in srgb, #ffd8e4 55%, transparent);
}

.frameCafe {
	border: 4px solid #4a3426;
	box-shadow: inset 0 0 0 2px color-mix(in srgb, #e8d5bd 50%, transparent);
}

.frameMinimal {
	background: var(--MI_THEME-panel);
	border: 1px solid var(--MI_THEME-divider);
}

.ambientSunbeam,
.ambientStars,
.ambientPetals {
	position: absolute;
	inset: 0;
	pointer-events: none;
}

.ambientSunbeam {
	background: radial-gradient(circle at 22% 18%, color-mix(in srgb, var(--MI_THEME-fgOnAccent) 22%, transparent), transparent 60%);
	opacity: 0.7;
}

.ambientStars {
	background:
		radial-gradient(2px 2px at 18% 22%, var(--MI_THEME-fgOnAccent), transparent),
		radial-gradient(2px 2px at 42% 14%, var(--MI_THEME-fgOnAccent), transparent),
		radial-gradient(1.5px 1.5px at 74% 26%, var(--MI_THEME-fgOnAccent), transparent),
		radial-gradient(2px 2px at 86% 18%, var(--MI_THEME-fgOnAccent), transparent);
	opacity: 0.55;
}

.ambientPetals {
	background:
		radial-gradient(3px 2px at 25% 24%, color-mix(in srgb, var(--MI_THEME-accent) 40%, var(--MI_THEME-fgOnAccent)), transparent),
		radial-gradient(3px 2px at 68% 30%, color-mix(in srgb, var(--MI_THEME-accent) 35%, var(--MI_THEME-fgOnAccent)), transparent),
		radial-gradient(2.5px 2px at 52% 18%, color-mix(in srgb, var(--MI_THEME-accent) 35%, var(--MI_THEME-fgOnAccent)), transparent);
	opacity: 0.65;
}

.animateAmbient {
	.ambientSunbeam {
		animation: ambientPulse 6s ease-in-out infinite;
	}
	.ambientStars {
		animation: ambientTwinkle 4.5s ease-in-out infinite;
	}
	.ambientPetals {
		animation: ambientDrift 7s ease-in-out infinite;
	}
}

@keyframes ambientPulse {
	0%, 100% { opacity: 0.45; }
	50% { opacity: 0.8; }
}

@keyframes ambientTwinkle {
	0%, 100% { opacity: 0.35; }
	50% { opacity: 0.75; }
}

@keyframes ambientDrift {
	0%, 100% { transform: translateY(0px) translateX(0px); opacity: 0.5; }
	50% { transform: translateY(8px) translateX(6px); opacity: 0.8; }
}

.toolbar {
	position: absolute;
	top: 8px;
	right: 8px;
	z-index: 3;
	display: flex;
	gap: 4px;
	opacity: 0.45;
	transition: opacity 160ms ease;
}

.toolBtn {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 28px;
	height: 28px;
	border-radius: 999px;
	background: color-mix(in srgb, var(--MI_THEME-panel) 84%, transparent);
	color: var(--MI_THEME-fg);
	backdrop-filter: blur(6px);

	&:hover {
		background: var(--MI_THEME-panel);
		color: var(--MI_THEME-accent);
	}
}

.petAnchor {
	position: absolute;
	transform: translateX(-50%);
	z-index: 2;
}

.petButton {
	display: block;
	padding: 0;
}

.bubbleWrap {
	position: absolute;
	left: 50%;
	bottom: calc(100% + 4px);
	transform: translateX(-50%);
	z-index: 4;
}

.heartBurst {
	position: absolute;
	left: 50%;
	top: 4px;
	transform: translateX(-50%);
	color: var(--MI_THEME-accent);
	font-size: 1.15em;
	pointer-events: none;
	animation: dioramaHeartFloat 900ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes dioramaHeartFloat {
	0% {
		opacity: 0;
		transform: translate(-50%, 8px) scale(0.7);
	}
	30% {
		opacity: 1;
		transform: translate(-50%, -6px) scale(1.1);
	}
	100% {
		opacity: 0;
		transform: translate(-50%, -22px) scale(0.95);
	}
}

.footerBadge {
	position: absolute;
	left: 8px;
	bottom: 6px;
	z-index: 3;
	display: inline-flex;
	align-items: center;
	gap: 4px;
	padding: 2px 8px;
	border-radius: 999px;
	font-size: 0.72em;
	color: var(--MI_THEME-fg);
	background: color-mix(in srgb, var(--MI_THEME-panel) 82%, transparent);
	backdrop-filter: blur(6px);
	opacity: 0.35;
	transition: opacity 160ms ease;
	pointer-events: none;
}

.badgeSep {
	opacity: 0.6;
}

.bubbleEnterActive,
.bubbleLeaveActive {
	transition: opacity 200ms ease, transform 200ms ease;
}

.bubbleEnterFrom,
.bubbleLeaveTo {
	opacity: 0;
	transform: translate(-50%, 6px) scale(0.96);
}
</style>
