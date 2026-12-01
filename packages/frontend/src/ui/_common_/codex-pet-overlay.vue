<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div
	v-if="visible"
	ref="rootEl"
	:class="[$style.root, { [$style.dragging]: dragging }]"
	:style="rootStyle"
>
	<Transition
		:enterActiveClass="prefer.s.animation ? $style.bubbleEnterActive : ''"
		:leaveActiveClass="prefer.s.animation ? $style.bubbleLeaveActive : ''"
		:enterFromClass="prefer.s.animation ? $style.bubbleEnterFrom : ''"
		:leaveToClass="prefer.s.animation ? $style.bubbleLeaveTo : ''"
	>
		<div
			v-if="codexPetState.settings.speechBubbleEnabled && codexPetState.currentSpeech"
			:class="[$style.bubbleWrap, { [$style.bubbleBelow]: placeBubbleBelow }]"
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
		@pointerdown="onPointerDown"
		@pointermove="onPetPointerMove"
		@contextmenu.prevent.stop="openContextMenu"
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
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue';
import type { MenuItem } from '@/types/menu.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { prefer } from '@/preferences.js';
import { mainRouter } from '@/router.js';
import { pendingApiRequestsCount } from '@/utility/misskey-api.js';
import MkCodexPetSprite from '@/components/MkCodexPetSprite.vue';
import MkCodexPetBubble from '@/components/MkCodexPetBubble.vue';
import {
	BUILTIN_PETS,
	CANONICAL_CELL_HEIGHT,
	CANONICAL_CELL_WIDTH,
} from '@/utility/codex-pet/types.js';
import type { PetRowName } from '@/utility/codex-pet/types.js';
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

const props = withDefaults(defineProps<{
	hidden?: boolean;
}>(), {
	hidden: false,
});

const rootEl = useTemplateRef('rootEl');
const zIndex = os.claimZIndex('middle');

const visible = computed(() => codexPetState.settings.floatingEnabled && !props.hidden);
const activePet = activeCodexPet;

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

const spriteWidth = computed(() => Math.round(CANONICAL_CELL_WIDTH * codexPetState.settings.scale));
const spriteHeight = computed(() => Math.round(CANONICAL_CELL_HEIGHT * codexPetState.settings.scale));

const viewportW = ref(typeof window !== 'undefined' ? window.innerWidth : 1280);
const viewportH = ref(typeof window !== 'undefined' ? window.innerHeight : 800);

const posX = ref(viewportW.value * codexPetState.settings.floatingAnchorX);
const posY = ref(viewportH.value * codexPetState.settings.floatingAnchorY);
const dragging = ref(false);
const walkDirection = ref<'left' | 'right' | null>(null);
const heartBurstKey = ref(0);

function clampPosition(x: number, y: number): { x: number; y: number } {
	const halfW = spriteWidth.value / 2 + 8;
	const minY = spriteHeight.value + 16;
	const maxX = Math.max(halfW, viewportW.value - halfW);
	const maxY = Math.max(minY, viewportH.value - 8);
	return {
		x: Math.min(maxX, Math.max(halfW, x)),
		y: Math.min(maxY, Math.max(minY, y)),
	};
}

function syncFromAnchor(): void {
	const rawX = viewportW.value * codexPetState.settings.floatingAnchorX;
	const rawY = viewportH.value * codexPetState.settings.floatingAnchorY;
	const clamped = clampPosition(rawX, rawY);
	posX.value = clamped.x;
	posY.value = clamped.y;
}

watch(() => [codexPetState.settings.floatingAnchorX, codexPetState.settings.floatingAnchorY], () => {
	if (!dragging.value) {
		syncFromAnchor();
	}
});

const placeBubbleBelow = computed(() => posY.value - spriteHeight.value < 130);

const rootStyle = computed(() => ({
	zIndex,
	left: `${Math.round(posX.value - spriteWidth.value / 2)}px`,
	top: `${Math.round(posY.value - spriteHeight.value)}px`,
}));

// Debounced API busy state so brief requests do not cause flickering
const apiBusy = ref(false);
let apiBusyTimer: number | null = null;
watch(pendingApiRequestsCount, (count) => {
	if (count > 0 && codexPetState.settings.reactToMisskeyEvents) {
		if (apiBusyTimer == null && !apiBusy.value) {
			apiBusyTimer = window.setTimeout(() => {
				apiBusyTimer = null;
				if (pendingApiRequestsCount.value > 0) {
					apiBusy.value = true;
				}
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

// Pointer look tracking
const pointerPos = ref<{ x: number; y: number; at: number } | null>(null);
const lookActive = ref(false);
let lookDecayTimer: number | null = null;

function onGlobalPointerMove(ev: PointerEvent): void {
	if (!visible.value || !codexPetState.settings.lookAtCursor) return;
	pointerPos.value = { x: ev.clientX, y: ev.clientY, at: Date.now() };
	lookActive.value = true;
	if (lookDecayTimer != null) window.clearTimeout(lookDecayTimer);
	lookDecayTimer = window.setTimeout(() => {
		lookActive.value = false;
		lookDecayTimer = null;
	}, 3500);
}

// Occasional review pose when unread notifications remain
const unreadPulse = ref(false);
let unreadPulseTimer: number | null = null;

function scheduleUnreadPulse(): void {
	if (unreadPulseTimer != null) window.clearTimeout(unreadPulseTimer);
	if (!codexPetState.hasUnreadNotification || !codexPetState.settings.reactToMisskeyEvents) {
		unreadPulse.value = false;
		return;
	}
	unreadPulseTimer = window.setTimeout(() => {
		unreadPulse.value = !unreadPulse.value;
		scheduleUnreadPulse();
	}, unreadPulse.value ? 2600 : 11000);
}

watch(() => [codexPetState.hasUnreadNotification, codexPetState.settings.reactToMisskeyEvents], () => {
	scheduleUnreadPulse();
});

const effectiveRowName = computed<PetRowName>(() => {
	if (dragging.value) return 'jumping';
	if (codexPetState.transientAction) return codexPetState.transientAction;
	if (codexPetState.streamDisconnected && codexPetState.settings.reactToMisskeyEvents) return 'failed';
	if (apiBusy.value && codexPetState.settings.reactToMisskeyEvents) return 'running';
	if (walkDirection.value === 'left') return 'running-left';
	if (walkDirection.value === 'right') return 'running-right';
	if (unreadPulse.value) return 'review';
	return 'idle';
});

const effectiveLookDirection = computed<number | null>(() => {
	if (!codexPetState.settings.lookAtCursor || effectiveSpriteVersion.value !== 2) return null;
	if (!lookActive.value || !pointerPos.value) return null;
	if (effectiveRowName.value !== 'idle' && effectiveRowName.value !== 'waiting') return null;

	const centerX = posX.value;
	const centerY = posY.value - spriteHeight.value * 0.52;
	return computeLookDirectionWithDeadzone(centerX, centerY, pointerPos.value.x, pointerPos.value.y);
});

// Autonomous wandering loop
let wanderRaf: number | null = null;
let wanderPauseTimer: number | null = null;
let wanderTargetX: number | null = null;
let lastWanderTs = 0;

function stopWanderMove(): void {
	if (wanderRaf != null) {
		window.cancelAnimationFrame(wanderRaf);
		wanderRaf = null;
	}
	walkDirection.value = null;
	wanderTargetX = null;
}

function scheduleNextWander(): void {
	if (wanderPauseTimer != null) {
		window.clearTimeout(wanderPauseTimer);
		wanderPauseTimer = null;
	}
	if (!visible.value || !codexPetState.settings.wanderEnabled) return;
	const delay = 4500 + Math.random() * 5500;
	wanderPauseTimer = window.setTimeout(() => {
		wanderPauseTimer = null;
		startWanderStep();
	}, delay);
}

function startWanderStep(): void {
	if (!visible.value || !codexPetState.settings.wanderEnabled || dragging.value) {
		scheduleNextWander();
		return;
	}
	if (codexPetState.transientAction || codexPetState.streamDisconnected || apiBusy.value) {
		scheduleNextWander();
		return;
	}

	const offset = (Math.random() * 2 - 1) * 180;
	const step = Math.abs(offset) < 48 ? (offset >= 0 ? 64 : -64) : offset;
	let candidate = clampPosition(posX.value + step, posY.value);
	if (Math.abs(candidate.x - posX.value) < 24) {
		candidate = clampPosition(posX.value - step, posY.value);
	}
	if (Math.abs(candidate.x - posX.value) < 24) {
		scheduleNextWander();
		return;
	}

	wanderTargetX = candidate.x;
	walkDirection.value = candidate.x > posX.value ? 'right' : 'left';
	lastWanderTs = performance.now();
	wanderRaf = window.requestAnimationFrame(stepWander);
}

function stepWander(now: number): void {
	if (
		wanderTargetX == null
		|| !visible.value
		|| !codexPetState.settings.wanderEnabled
		|| dragging.value
		|| codexPetState.transientAction != null
		|| codexPetState.streamDisconnected
		|| apiBusy.value
	) {
		stopWanderMove();
		if (!codexPetState.transientAction) {
			scheduleNextWander();
		}
		return;
	}

	const dt = Math.min(0.05, Math.max(0.001, (now - lastWanderTs) / 1000));
	lastWanderTs = now;
	const speed = 56;
	const diff = wanderTargetX - posX.value;
	if (Math.abs(diff) <= speed * dt) {
		posX.value = wanderTargetX;
		stopWanderMove();
		void updateCodexPetSettings({
			floatingAnchorX: posX.value / Math.max(1, viewportW.value),
		});
		scheduleNextWander();
		return;
	}

	posX.value += Math.sign(diff) * speed * dt;
	walkDirection.value = diff > 0 ? 'right' : 'left';
	wanderRaf = window.requestAnimationFrame(stepWander);
}

watch(() => [visible.value, codexPetState.settings.wanderEnabled], ([isVis, canWander]) => {
	stopWanderMove();
	if (wanderPauseTimer != null) {
		window.clearTimeout(wanderPauseTimer);
		wanderPauseTimer = null;
	}
	if (isVis && canWander) {
		scheduleNextWander();
	}
}, { immediate: true });

// Dragging + Click + Stroke-to-pet detection
let dragStartClientX = 0;
let dragStartClientY = 0;
let dragStartPosX = 0;
let dragStartPosY = 0;
let dragMoved = false;

let lastRubX = 0;
let lastRubDir = 0;
let rubFlipCount = 0;
let lastRubAt = 0;

watch(() => codexPetState.transientAction, (action) => {
	if (action != null) {
		const wasWalking = wanderRaf != null;
		stopWanderMove();
		if (wanderPauseTimer != null) {
			window.clearTimeout(wanderPauseTimer);
			wanderPauseTimer = null;
		}
		if (wasWalking) {
			void updateCodexPetSettings({
				floatingAnchorX: posX.value / Math.max(1, viewportW.value),
			});
		}
	} else if (visible.value && codexPetState.settings.wanderEnabled && !dragging.value) {
		scheduleNextWander();
	}
});

function triggerPetReaction(): void {
	const wasWalking = wanderRaf != null;
	stopWanderMove();
	if (wanderPauseTimer != null) {
		window.clearTimeout(wanderPauseTimer);
		wanderPauseTimer = null;
	}
	if (wasWalking) {
		void updateCodexPetSettings({
			floatingAnchorX: posX.value / Math.max(1, viewportW.value),
		});
	}
	heartBurstKey.value++;
	petTheCompanion();
}

function onPetPointerMove(ev: PointerEvent): void {
	if (dragging.value) return;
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
				triggerPetReaction();
			}
		}
		lastRubDir = dir;
		lastRubX = ev.clientX;
		lastRubAt = now;
	}
}

function onPointerDown(ev: PointerEvent): void {
	if (ev.button !== 0) return;
	stopWanderMove();
	dragStartClientX = ev.clientX;
	dragStartClientY = ev.clientY;
	dragStartPosX = posX.value;
	dragStartPosY = posY.value;
	dragMoved = false;

	const onMove = (moveEv: PointerEvent) => {
		const dx = moveEv.clientX - dragStartClientX;
		const dy = moveEv.clientY - dragStartClientY;
		if (!dragMoved && Math.hypot(dx, dy) > 6) {
			dragMoved = true;
			dragging.value = true;
		}
		if (dragMoved) {
			const clamped = clampPosition(dragStartPosX + dx, dragStartPosY + dy);
			posX.value = clamped.x;
			posY.value = clamped.y;
		}
	};

	const onUp = () => {
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerup', onUp);
		window.removeEventListener('pointercancel', onUp);

		if (dragMoved) {
			dragging.value = false;
			void updateCodexPetSettings({
				floatingAnchorX: posX.value / Math.max(1, viewportW.value),
				floatingAnchorY: posY.value / Math.max(1, viewportH.value),
			});
			scheduleNextWander();
		} else {
			triggerPetReaction();
		}
	};

	window.addEventListener('pointermove', onMove, { passive: true });
	window.addEventListener('pointerup', onUp, { once: true });
	window.addEventListener('pointercancel', onUp, { once: true });
}

function openContextMenu(ev: MouseEvent): void {
	const switchItems: MenuItem[] = allCodexPets.value.map(pet => ({
		text: pet.displayName,
		icon: pet.id === activePet.value.id ? 'ti ti-check' : 'ti ti-paw',
		action: () => {
			void updateCodexPetSettings({ activePetId: pet.id });
		},
	}));

	const items: MenuItem[] = [
		{
			text: i18n.ts._codexPet.petMenuPet,
			icon: 'ti ti-heart',
			action: () => triggerPetReaction(),
		},
		{
			type: 'parent',
			text: i18n.ts._codexPet.petMenuSwitch,
			icon: 'ti ti-switch-horizontal',
			children: switchItems,
		},
		{
			type: 'switch',
			text: i18n.ts._codexPet.wanderEnabled,
			icon: 'ti ti-walk',
			ref: computed({
				get: () => codexPetState.settings.wanderEnabled,
				set: (val: boolean) => {
					void updateCodexPetSettings({ wanderEnabled: val });
				},
			}),
		},
		{ type: 'divider' },
		{
			text: i18n.ts._codexPet.petMenuOpenSettings,
			icon: 'ti ti-settings',
			action: () => {
				mainRouter.push('/settings/pet');
			},
		},
		{
			text: i18n.ts._codexPet.petMenuHide,
			icon: 'ti ti-eye-off',
			action: () => {
				void updateCodexPetSettings({ floatingEnabled: false });
			},
		},
	];

	os.popupMenu(items, ev.currentTarget ?? rootEl.value ?? ev.target);
}

function onResize(): void {
	viewportW.value = window.innerWidth;
	viewportH.value = window.innerHeight;
	syncFromAnchor();
}

onMounted(() => {
	startCodexPetController();
	syncFromAnchor();
	window.addEventListener('resize', onResize, { passive: true });
	window.addEventListener('pointermove', onGlobalPointerMove, { passive: true });
});

onUnmounted(() => {
	stopWanderMove();
	if (wanderPauseTimer != null) window.clearTimeout(wanderPauseTimer);
	if (lookDecayTimer != null) window.clearTimeout(lookDecayTimer);
	if (unreadPulseTimer != null) window.clearTimeout(unreadPulseTimer);
	if (apiBusyTimer != null) window.clearTimeout(apiBusyTimer);
	window.removeEventListener('resize', onResize);
	window.removeEventListener('pointermove', onGlobalPointerMove);
});
</script>

<style lang="scss" module>
.root {
	position: fixed;
	pointer-events: none;
	user-select: none;
	touch-action: none;
}

.dragging {
	cursor: grabbing;
}

.petButton {
	display: block;
	padding: 0;
	border-radius: var(--MI-radius);
	pointer-events: auto;
	cursor: grab;

	&:active {
		cursor: grabbing;
	}
}

.bubbleWrap {
	position: absolute;
	left: 50%;
	bottom: calc(100% + 6px);
	transform: translateX(-50%);
	z-index: 2;
}

.bubbleBelow {
	bottom: auto;
	top: calc(100% + 6px);
}

.heartBurst {
	position: absolute;
	left: 50%;
	top: 8px;
	transform: translateX(-50%);
	color: var(--MI_THEME-accent);
	font-size: 1.25em;
	pointer-events: none;
	animation: codexPetHeartFloat 900ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

@keyframes codexPetHeartFloat {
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
		transform: translate(-50%, -26px) scale(0.95);
	}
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
