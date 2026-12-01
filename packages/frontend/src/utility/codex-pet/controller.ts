/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type * as Misskey from 'misskey-js';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import { useStream } from '@/stream.js';
import { store } from '@/store.js';
import { globalEvents } from '@/events.js';
import { genId } from '@/utility/id.js';
import { formatNotificationSpeech, pickPettingSpeech } from './animation.js';
import { codexPetState, initCodexPetStore } from './store.js';
import type { PetRowName, PetSpeechEvent } from './types.js';

let started = false;
let actionTimer: number | null = null;
let speechTimer: number | null = null;
let pettingCount = 0;

export function triggerPetAction(action: PetRowName, durationMs = 2400): void {
	if (actionTimer != null) {
		window.clearTimeout(actionTimer);
		actionTimer = null;
	}
	codexPetState.transientAction = action;
	codexPetState.transientUntil = Date.now() + durationMs;
	actionTimer = window.setTimeout(() => {
		if (Date.now() >= codexPetState.transientUntil - 20) {
			codexPetState.transientAction = null;
			codexPetState.transientUntil = 0;
		}
		actionTimer = null;
	}, durationMs);
}

export function triggerPetSpeech(event: Omit<PetSpeechEvent, 'id'>): void {
	if (speechTimer != null) {
		window.clearTimeout(speechTimer);
		speechTimer = null;
	}

	const speech: PetSpeechEvent = {
		...event,
		id: genId(),
	};
	codexPetState.currentSpeech = speech;
	triggerPetAction(speech.action, Math.min(speech.durationMs, 3200));

	speechTimer = window.setTimeout(() => {
		if (codexPetState.currentSpeech?.id === speech.id) {
			codexPetState.currentSpeech = null;
		}
		speechTimer = null;
	}, speech.durationMs);
}

export function dismissPetSpeech(): void {
	if (speechTimer != null) {
		window.clearTimeout(speechTimer);
		speechTimer = null;
	}
	codexPetState.currentSpeech = null;
}

export function petTheCompanion(): void {
	const text = pickPettingSpeech(pettingCount++);
	if (codexPetState.settings.speechBubbleEnabled) {
		triggerPetSpeech({
			text,
			iconClass: 'ti ti-heart-filled',
			action: 'waving',
			durationMs: 3200,
		});
	} else {
		triggerPetAction('waving', 2400);
	}
}

function handleNotification(notification: Misskey.entities.Notification): void {
	if (!codexPetState.settings.reactToMisskeyEvents) return;
	if (typeof window !== 'undefined' && window.document.visibilityState !== 'visible') return;

	const speech = formatNotificationSpeech(notification);
	if (codexPetState.settings.speechBubbleEnabled) {
		triggerPetSpeech(speech);
	} else {
		triggerPetAction(speech.action, 2600);
	}
}

function handleNotePosted(): void {
	if (!codexPetState.settings.reactToMisskeyEvents) return;
	if (codexPetState.settings.speechBubbleEnabled) {
		triggerPetSpeech({
			text: i18n.ts._codexPet.speechPosted,
			iconClass: 'ti ti-send',
			action: 'jumping',
			durationMs: 3600,
		});
	} else {
		triggerPetAction('jumping', 2200);
	}
}

function handleStreamDisconnected(): void {
	codexPetState.streamDisconnected = true;
	if (!codexPetState.settings.reactToMisskeyEvents) return;
	if (codexPetState.settings.speechBubbleEnabled) {
		triggerPetSpeech({
			text: i18n.ts._codexPet.speechDisconnected,
			iconClass: 'ti ti-alert-triangle',
			action: 'failed',
			durationMs: 6000,
		});
	} else {
		triggerPetAction('failed', 3000);
	}
}

function handleStreamConnected(): void {
	const wasDisconnected = codexPetState.streamDisconnected;
	codexPetState.streamDisconnected = false;
	if (wasDisconnected && codexPetState.settings.reactToMisskeyEvents) {
		if (codexPetState.settings.speechBubbleEnabled) {
			triggerPetSpeech({
				text: i18n.ts._codexPet.speechReconnected,
				iconClass: 'ti ti-plug-connected',
				action: 'waving',
				durationMs: 4000,
			});
		} else {
			triggerPetAction('waving', 2200);
		}
	}
}

export function startCodexPetController(): void {
	void initCodexPetStore();

	if (started) return;
	started = true;

	globalEvents.on('clientNotification', handleNotification);
	globalEvents.on('notePosted', handleNotePosted);

	if ($i && store.s.realtimeMode) {
		const stream = useStream();
		const mainChannel = stream.useChannel('main');
		mainChannel.on('notification', handleNotification);
		mainChannel.on('unreadNotification', () => {
			codexPetState.hasUnreadNotification = true;
		});
		mainChannel.on('readAllNotifications', () => {
			codexPetState.hasUnreadNotification = false;
		});
		stream.on('_disconnected_', handleStreamDisconnected);
		stream.on('_connected_', handleStreamConnected);
	}
}
