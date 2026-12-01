/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { EmojiRequestsRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { DI } from '@/di-symbols.js';

export const meta = {
	tags: ['emojis'],

	requireCredential: true,

	kind: 'write:account',

	errors: {
		noSuchRequest: {
			message: 'No such emoji request.',
			code: 'NO_SUCH_REQUEST',
			id: '5207f624-5d5b-4237-8adc-d651ade8fc6d',
		},
		notPending: {
			message: 'Only pending requests can be canceled.',
			code: 'NOT_PENDING',
			id: '298d41b3-c2a7-4faa-8e42-30fc2027d934',
		},
	},

	res: {
		type: 'object',
		optional: false, nullable: false,
		properties: {
			id: { type: 'string', optional: false, nullable: false, format: 'id' },
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		requestId: { type: 'string', format: 'misskey:id' },
	},
	required: ['requestId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.emojiRequestsRepository)
		private emojiRequestsRepository: EmojiRequestsRepository,
	) {
		super(meta, paramDef, async (ps, me) => {
			const request = await this.emojiRequestsRepository.findOneBy({
				id: ps.requestId,
				userId: me.id,
			});
			if (request == null) {
				throw new ApiError(meta.errors.noSuchRequest);
			}
			if (request.status !== 'pending') {
				throw new ApiError(meta.errors.notPending);
			}

			await this.emojiRequestsRepository.delete(request.id);
			return { id: request.id };
		});
	}
}
