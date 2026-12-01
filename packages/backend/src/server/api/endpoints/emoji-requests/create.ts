/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { DriveFilesRepository, EmojiRequestsRepository } from '@/models/_.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { DI } from '@/di-symbols.js';
import { FILE_TYPE_IMAGE } from '@/const.js';
import type Logger from '@/logger.js';
import { LoggerService } from '@/core/LoggerService.js';
import { IdService } from '@/core/IdService.js';
import { RoleService } from '@/core/RoleService.js';
import { CustomEmojiService } from '@/core/CustomEmojiService.js';
import { NotificationService } from '@/core/NotificationService.js';
import { EmojiRequestEntityService } from '@/core/entities/EmojiRequestEntityService.js';

export const meta = {
	tags: ['emojis'],

	requireCredential: true,

	prohibitMoved: true,

	kind: 'write:account',

	limit: {
		duration: 1000 * 60 * 60 * 24,
		max: 20,
		minInterval: 1000 * 10,
	},

	errors: {
		noSuchFile: {
			message: 'File not found or not owned by you.',
			code: 'NO_SUCH_FILE',
			id: '250056a6-622a-43f2-8be6-cf23630d80ce',
		},
		unsupportedFileType: {
			message: 'Unsupported file type.',
			code: 'UNSUPPORTED_FILE_TYPE',
			id: 'fdacc6d3-5e52-4059-ae9e-dc6eba19d791',
		},
		duplicateName: {
			message: 'An emoji with this name already exists.',
			code: 'DUPLICATE_NAME',
			id: 'e7eb5f04-32ad-447b-9d21-9c755202aab3',
		},
		duplicatePendingName: {
			message: 'A pending request with this name already exists.',
			code: 'DUPLICATE_PENDING_NAME',
			id: 'df326ec4-1ed2-4eaa-90b0-f78bec7012b6',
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
		name: { type: 'string', minLength: 1, maxLength: 128, pattern: '^[a-zA-Z0-9_]+$' },
		fileId: { type: 'string', format: 'misskey:id' },
		category: { type: 'string', nullable: true, maxLength: 128, default: 'MSJP絵文字' },
		aliases: {
			type: 'array',
			maxItems: 32,
			items: {
				type: 'string',
				minLength: 1,
				maxLength: 128,
			},
			default: [],
		},
		license: { type: 'string', nullable: true, maxLength: 1024 },
		isSensitive: { type: 'boolean', default: false },
		localOnly: { type: 'boolean', default: false },
		comment: { type: 'string', nullable: true, maxLength: 1024 },
	},
	required: ['name', 'fileId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	private logger: Logger;

	constructor(
		@Inject(DI.emojiRequestsRepository)
		private emojiRequestsRepository: EmojiRequestsRepository,

		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		private idService: IdService,
		private roleService: RoleService,
		private customEmojiService: CustomEmojiService,
		private notificationService: NotificationService,
		private emojiRequestEntityService: EmojiRequestEntityService,
		loggerService: LoggerService,
	) {
		super(meta, paramDef, async (ps, me) => {
			const driveFile = await this.driveFilesRepository.findOneBy({
				id: ps.fileId,
				userId: me.id,
			});
			if (driveFile == null) {
				throw new ApiError(meta.errors.noSuchFile);
			}

			if (!FILE_TYPE_IMAGE.includes(driveFile.type) || driveFile.type === 'image/svg+xml') {
				throw new ApiError(meta.errors.unsupportedFileType);
			}

			const isDuplicate = await this.customEmojiService.checkDuplicate(ps.name);
			if (isDuplicate) {
				throw new ApiError(meta.errors.duplicateName);
			}

			const existingPending = await this.emojiRequestsRepository.findOneBy({
				name: ps.name,
				status: 'pending',
			});
			if (existingPending != null) {
				throw new ApiError(meta.errors.duplicatePendingName);
			}

			const trimmedCategory = ps.category?.trim();
			const category = trimmedCategory ? trimmedCategory : 'MSJP絵文字';
			const trimmedLicense = ps.license?.trim();
			const trimmedComment = ps.comment?.trim();

			const request = await this.emojiRequestsRepository.insertOne({
				id: this.idService.gen(),
				userId: me.id,
				fileId: driveFile.id,
				name: ps.name,
				category,
				aliases: (ps.aliases ?? []).map(a => a.trim()).filter(a => a.length > 0),
				license: trimmedLicense ? trimmedLicense : null,
				isSensitive: ps.isSensitive ?? false,
				localOnly: ps.localOnly ?? false,
				comment: trimmedComment ? trimmedComment : null,
				status: 'pending',
			});
			request.file = driveFile;

			this.roleService.getModeratorIds({ includeAdmins: true, includeRoot: true }).then(moderatorIds => {
				for (const moderatorId of moderatorIds) {
					if (moderatorId === me.id) continue;
					this.notificationService.createNotification(moderatorId, 'emojiRequestReceived', {
						requestId: request.id,
						emojiName: request.name,
					});
				}
			}).catch(err => {
				this.logger.warn(`failed to notify emoji moderators: ${err instanceof Error ? err.message : String(err)}`);
			});

			return await this.emojiRequestEntityService.pack(request);
		});
		this.logger = loggerService.getLogger('emoji-requests');
	}
}
