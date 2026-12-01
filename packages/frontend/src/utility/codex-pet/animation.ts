/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import type * as Misskey from 'misskey-js';
import { i18n } from '@/i18n.js';
import {
	LOOK_DEADZONE_RADIUS_PX,
	LOOK_DIRECTIONS_COUNT,
	PET_ROW_DEFAULT_FPS,
	PET_ROW_FRAME_COUNTS,
	PET_ROW_FRAME_DURATIONS_MS,
	PET_ROW_INDEX,
	SPRITE_ROWS_V1,
	SPRITE_ROWS_V2,
} from './types.js';
import type { PetRowName, PetSpeechEvent } from './types.js';

export function getRowCount(version: 1 | 2): number {
	return version === 2 ? SPRITE_ROWS_V2 : SPRITE_ROWS_V1;
}

export function getRowFps(rowName: PetRowName): number {
	return PET_ROW_DEFAULT_FPS[rowName];
}

export function getRowFrameCount(rowName: PetRowName): number {
	return PET_ROW_FRAME_COUNTS[rowName];
}

export function getRowFrameDurationMs(rowName: PetRowName, frameIndex: number): number {
	const durations = PET_ROW_FRAME_DURATIONS_MS[rowName];
	const idx = ((Math.floor(frameIndex) % durations.length) + durations.length) % durations.length;
	return durations[idx];
}

export function getRowIndex(rowName: PetRowName): number {
	return PET_ROW_INDEX[rowName];
}

/**
 * Computes the 16-way clockwise look direction index (0 = straight up 0 deg, 4 = right 90 deg, etc.).
 */
export function computeLookDirectionIndex(
	petCenterX: number,
	petCenterY: number,
	pointerX: number,
	pointerY: number,
): number {
	const dx = pointerX - petCenterX;
	const dy = pointerY - petCenterY;
	const deg = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
	return Math.round(deg / 22.5) % LOOK_DIRECTIONS_COUNT;
}

export function computeLookDirectionWithDeadzone(
	petCenterX: number,
	petCenterY: number,
	pointerX: number,
	pointerY: number,
	deadzonePx = LOOK_DEADZONE_RADIUS_PX,
): number | null {
	if (Math.hypot(pointerX - petCenterX, pointerY - petCenterY) < deadzonePx) {
		return null;
	}
	return computeLookDirectionIndex(petCenterX, petCenterY, pointerX, pointerY);
}

export function lookDirectionToCell(dirIndex: number): { row: number; col: number } {
	const normalized = ((Math.round(dirIndex) % LOOK_DIRECTIONS_COUNT) + LOOK_DIRECTIONS_COUNT) % LOOK_DIRECTIONS_COUNT;
	if (normalized < 8) {
		return { row: 9, col: normalized };
	}
	return { row: 10, col: normalized - 8 };
}

export function pickPettingSpeech(index: number): string {
	const slot = ((index % 4) + 4) % 4;
	switch (slot) {
		case 0:
			return i18n.ts._codexPet.petting1;
		case 1:
			return i18n.ts._codexPet.petting2;
		case 2:
			return i18n.ts._codexPet.petting3;
		default:
			return i18n.ts._codexPet.petting4;
	}
}

function formatUserDisplayName(user: { name?: string | null; username: string } | null | undefined): string {
	if (!user) return 'Someone';
	const trimmed = user.name?.trim();
	return trimmed ? trimmed : `@${user.username}`;
}

function summarizeText(text: string | null | undefined, maxLength = 48): string | null {
	if (!text) return null;
	const singleLine = text.replace(/\s+/g, ' ').trim();
	if (!singleLine) return null;
	if (singleLine.length <= maxLength) return singleLine;
	return `${singleLine.slice(0, maxLength - 1)}…`;
}

function userRoute(user: { username: string; host?: string | null }): string {
	return user.host ? `/@${user.username}@${user.host}` : `/@${user.username}`;
}

export function formatNotificationSpeech(
	notification: Misskey.entities.Notification,
): Omit<PetSpeechEvent, 'id'> {
	switch (notification.type) {
		case 'reaction':
			return {
				text: i18n.tsx._codexPet.speechReaction({ name: formatUserDisplayName(notification.user) }),
				subtext: summarizeText(notification.note.text ?? notification.note.cw),
				iconClass: 'ti ti-heart',
				to: `/notes/${notification.note.id}`,
				action: 'jumping',
				durationMs: 5500,
			};
		case 'reaction:grouped':
			return {
				text: i18n.tsx._codexPet.speechReactionGrouped({ n: notification.reactions.length }),
				subtext: summarizeText(notification.note.text ?? notification.note.cw),
				iconClass: 'ti ti-heart',
				to: `/notes/${notification.note.id}`,
				action: 'jumping',
				durationMs: 5500,
			};
		case 'reply':
			return {
				text: i18n.tsx._codexPet.speechReply({ name: formatUserDisplayName(notification.user) }),
				subtext: summarizeText(notification.note.text ?? notification.note.cw),
				iconClass: 'ti ti-arrow-back-up',
				to: `/notes/${notification.note.id}`,
				action: 'review',
				durationMs: 6500,
			};
		case 'mention':
			return {
				text: i18n.tsx._codexPet.speechMention({ name: formatUserDisplayName(notification.user) }),
				subtext: summarizeText(notification.note.text ?? notification.note.cw),
				iconClass: 'ti ti-at',
				to: `/notes/${notification.note.id}`,
				action: 'review',
				durationMs: 6500,
			};
		case 'renote':
			return {
				text: i18n.tsx._codexPet.speechRenote({ name: formatUserDisplayName(notification.user) }),
				subtext: summarizeText(notification.note.renote?.text ?? notification.note.renote?.cw),
				iconClass: 'ti ti-repeat',
				to: `/notes/${notification.note.id}`,
				action: 'jumping',
				durationMs: 5500,
			};
		case 'renote:grouped':
			return {
				text: i18n.tsx._codexPet.speechRenoteGrouped({ n: notification.users.length }),
				subtext: summarizeText(notification.note.renote?.text ?? notification.note.renote?.cw),
				iconClass: 'ti ti-repeat',
				to: `/notes/${notification.note.id}`,
				action: 'jumping',
				durationMs: 5500,
			};
		case 'quote':
			return {
				text: i18n.tsx._codexPet.speechQuote({ name: formatUserDisplayName(notification.user) }),
				subtext: summarizeText(notification.note.text ?? notification.note.cw),
				iconClass: 'ti ti-quote',
				to: `/notes/${notification.note.id}`,
				action: 'review',
				durationMs: 6000,
			};
		case 'follow':
			return {
				text: i18n.tsx._codexPet.speechFollow({ name: formatUserDisplayName(notification.user) }),
				iconClass: 'ti ti-user-plus',
				to: userRoute(notification.user),
				action: 'waving',
				durationMs: 6000,
			};
		case 'receiveFollowRequest':
			return {
				text: i18n.tsx._codexPet.speechFollowRequest({ name: formatUserDisplayName(notification.user) }),
				iconClass: 'ti ti-clock',
				to: '/my/follow-requests',
				action: 'waiting',
				durationMs: 6500,
			};
		case 'followRequestAccepted':
			return {
				text: i18n.tsx._codexPet.speechFollowAccepted({ name: formatUserDisplayName(notification.user) }),
				iconClass: 'ti ti-check',
				to: userRoute(notification.user),
				action: 'waving',
				durationMs: 5500,
			};
		case 'pollEnded':
			return {
				text: i18n.ts._codexPet.speechPollEnded,
				subtext: summarizeText(notification.note.text),
				iconClass: 'ti ti-chart-arrows',
				to: `/notes/${notification.note.id}`,
				action: 'review',
				durationMs: 5500,
			};
		case 'achievementEarned':
			return {
				text: i18n.ts._codexPet.speechAchievement,
				iconClass: 'ti ti-medal',
				to: '/my/achievements',
				action: 'jumping',
				durationMs: 6000,
			};
		case 'updateInfo':
			return {
				text: i18n.ts._codexPet.speechUpdateInfo,
				iconClass: 'ti ti-speakerphone',
				to: '/updates',
				action: 'review',
				durationMs: 6000,
			};
		case 'scheduledNotePosted':
			return {
				text: i18n.ts._codexPet.speechScheduledPosted,
				subtext: summarizeText(notification.note.text),
				iconClass: 'ti ti-send',
				to: `/notes/${notification.note.id}`,
				action: 'jumping',
				durationMs: 5500,
			};
		case 'scheduledNotePostFailed':
			return {
				text: i18n.ts._codexPet.speechScheduledFailed,
				iconClass: 'ti ti-alert-triangle',
				action: 'failed',
				durationMs: 6500,
			};
		case 'chatRoomInvitationReceived':
			return {
				text: i18n.ts._codexPet.speechChatInvite,
				iconClass: 'ti ti-messages',
				to: '/chat',
				action: 'waving',
				durationMs: 6000,
			};
		case 'note':
			return {
				text: i18n.tsx._codexPet.speechNewNote({ name: formatUserDisplayName(notification.note.user) }),
				subtext: summarizeText(notification.note.text ?? notification.note.cw),
				iconClass: 'ti ti-note',
				to: `/notes/${notification.note.id}`,
				action: 'review',
				durationMs: 5500,
			};
		case 'test':
			return {
				text: i18n.ts._codexPet.speechTestNotification,
				iconClass: 'ti ti-bell',
				action: 'waving',
				durationMs: 5000,
			};
		default:
			return {
				text: i18n.ts._codexPet.speechGenericNotification,
				iconClass: 'ti ti-bell',
				action: 'review',
				durationMs: 5000,
			};
	}
}
