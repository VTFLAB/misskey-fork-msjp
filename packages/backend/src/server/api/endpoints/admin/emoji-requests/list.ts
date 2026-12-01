/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { EmojiRequestsRepository } from '@/models/_.js';
import { emojiRequestStatuses } from '@/models/EmojiRequest.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { QueryService } from '@/core/QueryService.js';
import { DI } from '@/di-symbols.js';
import { EmojiRequestEntityService } from '@/core/entities/EmojiRequestEntityService.js';

export const meta = {
	tags: ['admin'],

	requireCredential: true,
	requiredRolePolicy: 'canManageCustomEmojis',
	kind: 'read:admin:emoji',

	res: {
		type: 'array',
		optional: false, nullable: false,
		items: {
			type: 'object',
			optional: false, nullable: false,
			ref: 'CustomEmojiRequest',
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
		sinceId: { type: 'string', format: 'misskey:id' },
		untilId: { type: 'string', format: 'misskey:id' },
		status: { type: 'string', enum: emojiRequestStatuses },
	},
	required: [],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	constructor(
		@Inject(DI.emojiRequestsRepository)
		private emojiRequestsRepository: EmojiRequestsRepository,

		private emojiRequestEntityService: EmojiRequestEntityService,
		private queryService: QueryService,
	) {
		super(meta, paramDef, async (ps) => {
			const query = this.queryService.makePaginationQuery(
				this.emojiRequestsRepository.createQueryBuilder('request'),
				ps.sinceId,
				ps.untilId,
			)
				.leftJoinAndSelect('request.user', 'user')
				.leftJoinAndSelect('request.file', 'file')
				.leftJoinAndSelect('request.reviewer', 'reviewer');

			if (ps.status != null) {
				query.andWhere('request.status = :status', { status: ps.status });
			}

			const requests = await query.limit(ps.limit).getMany();
			return await this.emojiRequestEntityService.packMany(requests, { withUser: true });
		});
	}
}
