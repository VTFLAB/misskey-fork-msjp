/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { EmojiRequestsRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { DI } from '@/di-symbols.js';
import { EmojiRequestEntityService } from '@/core/entities/EmojiRequestEntityService.js';
import { NotificationService } from '@/core/NotificationService.js';

export const meta = {
	tags: ['admin'],

	requireCredential: true,
	requiredRolePolicy: 'canManageCustomEmojis',
	kind: 'write:admin:emoji',

	errors: {
		noSuchRequest: {
			message: 'No such emoji request.',
			code: 'NO_SUCH_REQUEST',
			id: 'eba6aadb-d015-46a1-981e-12ea4edb530e',
		},
		alreadyProcessed: {
			message: 'This request has already been processed.',
			code: 'ALREADY_PROCESSED',
			id: '4f3f6c61-658e-4e8f-8e73-5a1f3c8e99d1',
		},
	},

	res: {
		type: 'object',
		optional: false, nullable: false,
		ref: 'CustomEmojiRequest',
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		requestId: { type: 'string', format: 'misskey:id' },
		reviewComment: { type: 'string', nullable: true, maxLength: 1024 },
	},
	required: ['requestId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.emojiRequestsRepository)
		private emojiRequestsRepository: EmojiRequestsRepository,

		private emojiRequestEntityService: EmojiRequestEntityService,
		private notificationService: NotificationService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const request = await this.emojiRequestsRepository.findOne({
				where: { id: ps.requestId },
				relations: { user: true, file: true },
			});
			if (request == null) {
				throw new ApiError(meta.errors.noSuchRequest);
			}
			if (request.status !== 'pending') {
				throw new ApiError(meta.errors.alreadyProcessed);
			}

			const finalReviewComment = ps.reviewComment?.trim() ? ps.reviewComment.trim() : null;
			const updatedAt = new Date();

			await this.emojiRequestsRepository.update(request.id, {
				status: 'rejected',
				reviewerId: me.id,
				reviewComment: finalReviewComment,
				updatedAt,
			});

			request.status = 'rejected';
			request.reviewerId = me.id;
			request.reviewer = me;
			request.reviewComment = finalReviewComment;
			request.updatedAt = updatedAt;

			if (request.userId !== me.id) {
				this.notificationService.createNotification(request.userId, 'emojiRequestResolved', {
					requestId: request.id,
					emojiName: request.name,
					decision: 'rejected',
					reviewComment: finalReviewComment,
				});
			}

			return await this.emojiRequestEntityService.pack(request, { withUser: true });
		});
	}
}
