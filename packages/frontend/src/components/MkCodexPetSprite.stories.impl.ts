/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

/* eslint-disable @typescript-eslint/explicit-function-return-type */
/* eslint-disable import/no-default-export */
import type { StoryObj } from '@storybook/vue3';
import MkCodexPetSprite from './MkCodexPetSprite.vue';

export const Default = {
	render(args) {
		return {
			components: { MkCodexPetSprite },
			setup() {
				return { args };
			},
			template: '<MkCodexPetSprite v-bind="args" />',
		};
	},
	args: {
		src: '/client-assets/codex-pet/default-pet/spritesheet.webp?v=2',
		spriteVersion: 2,
		rowName: 'idle',
		width: 144,
		height: 156,
		paused: false,
	},
	parameters: {
		layout: 'centered',
	},
} satisfies StoryObj<typeof MkCodexPetSprite>;

export const Waving = {
	...Default,
	args: {
		...Default.args,
		rowName: 'waving',
	},
} satisfies StoryObj<typeof MkCodexPetSprite>;

export const LookUpRight = {
	...Default,
	args: {
		...Default.args,
		lookDirection: 2,
	},
} satisfies StoryObj<typeof MkCodexPetSprite>;
