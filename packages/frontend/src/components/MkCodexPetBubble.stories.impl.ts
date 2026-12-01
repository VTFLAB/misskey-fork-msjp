/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import { action } from 'storybook/actions';
import type { StoryObj } from '@storybook/vue3';
import MkCodexPetBubble from './MkCodexPetBubble.vue';

export const Default = {
	render(args) {
		return {
			components: { MkCodexPetBubble },
			setup() {
				return { args };
			},
			computed: {
				events() {
					return {
						close: action('close'),
					};
				},
			},
			template: '<MkCodexPetBubble v-bind="args" v-on="events" />',
		};
	},
	args: {
		speech: {
			id: 'sample-1',
			text: 'しゅいろさんがリアクションしたよ！',
			subtext: 'こんにちは、いい天気ですね。',
			iconClass: 'ti ti-heart',
			to: '/notes/sample',
			action: 'jumping',
			durationMs: 5000,
		},
	},
	parameters: {
		layout: 'centered',
	},
} satisfies StoryObj<typeof MkCodexPetBubble>;
