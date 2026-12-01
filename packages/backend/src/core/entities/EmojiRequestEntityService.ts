/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Injectable } from '@nestjs/common';
import type { MiEmojiRequest } from '@/models/_.js';
import type { Packed } from '@/misc/json-schema.js';
import { bindThis } from '@/decorators.js';
import { IdService } from '@/core/IdService.js';
import { DriveFileEntityService } from '@/core/entities/DriveFileEntityService.js';
import { UserEntityService } from '@/core/entities/UserEntityService.js';

@Injectable()
export class EmojiRequestEntityService {
	constructor(
		private idService: IdService,
		private driveFileEntityService: DriveFileEntityService,
		private userEntityService: UserEntityService,
	) {
	}

	@bindThis
	public async pack(src: MiEmojiRequest, opts: { withUser?: boolean } = {}): Promise<Packed<'CustomEmojiRequest'>> {
		const file = src.file != null
			? await this.driveFileEntityService.pack(src.file)
			: (src.fileId != null ? await this.driveFileEntityService.pack(src.fileId).catch(() => null) : null);

		const reviewer = src.reviewer != null || src.reviewerId != null
			? await this.userEntityService.pack(src.reviewer ?? src.reviewerId!).catch(() => null)
			: null;

		return {
			id: src.id,
			createdAt: this.idService.parse(src.id).date.toISOString(),
			updatedAt: src.updatedAt?.toISOString() ?? null,
			name: src.name,
			category: src.category,
			aliases: src.aliases,
			license: src.license,
			isSensitive: src.isSensitive,
			localOnly: src.localOnly,
			comment: src.comment,
			status: src.status,
			reviewComment: src.reviewComment,
			registeredEmojiId: src.registeredEmojiId,
			file,
			reviewer,
			...(opts.withUser ? {
				user: src.user != null || src.userId != null
					? await this.userEntityService.pack(src.user ?? src.userId).catch(() => null)
					: null,
			} : {}),
		};
	}

	@bindThis
	public async packMany(src: MiEmojiRequest[], opts: { withUser?: boolean } = {}): Promise<Packed<'CustomEmojiRequest'>[]> {
		return Promise.all(src.map(x => this.pack(x, opts)));
	}
}
