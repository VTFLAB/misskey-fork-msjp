/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Inject, Injectable } from '@nestjs/common';
import type { DriveFilesRepository, EmojiRequestsRepository } from '@/models/_.js';
import type { MiDriveFile } from '@/models/DriveFile.js';
import { Endpoint } from '@/server/api/endpoint-base.js';
import { ApiError } from '@/server/api/error.js';
import { DI } from '@/di-symbols.js';
import { FILE_TYPE_IMAGE } from '@/const.js';
import type Logger from '@/logger.js';
import { LoggerService } from '@/core/LoggerService.js';
import { DriveService } from '@/core/DriveService.js';
import { CustomEmojiService } from '@/core/CustomEmojiService.js';
import { EmojiEntityService } from '@/core/entities/EmojiEntityService.js';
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
			id: '3c16d883-02fe-48ac-9bbb-cab3407ac413',
		},
		alreadyProcessed: {
			message: 'This request has already been processed.',
			code: 'ALREADY_PROCESSED',
			id: '10930786-cf09-4f8d-ac5a-e5a4255c72fa',
		},
		noSuchFile: {
			message: 'The attached file no longer exists.',
			code: 'NO_SUCH_FILE',
			id: 'd281472c-5245-4fe7-ad8b-fc9be6d7ec1c',
		},
		unsupportedFileType: {
			message: 'Unsupported file type.',
			code: 'UNSUPPORTED_FILE_TYPE',
			id: '938220cc-6004-4c53-9789-57fa2f2a9f9d',
		},
		duplicateName: {
			message: 'An emoji with this name already exists.',
			code: 'DUPLICATE_NAME',
			id: '67e209bb-80e0-4b1b-a435-1644fa953922',
		},
	},

	res: {
		type: 'object',
		optional: false, nullable: false,
		properties: {
			request: {
				type: 'object',
				optional: false, nullable: false,
				ref: 'CustomEmojiRequest',
			},
			emoji: {
				type: 'object',
				optional: false, nullable: false,
				ref: 'EmojiDetailed',
			},
		},
	},
} as const;

export const paramDef = {
	type: 'object',
	properties: {
		requestId: { type: 'string', format: 'misskey:id' },
		name: { type: 'string', minLength: 1, maxLength: 128, pattern: '^[a-zA-Z0-9_]+$' },
		category: { type: 'string', nullable: true, maxLength: 128 },
		aliases: {
			type: 'array',
			maxItems: 32,
			items: {
				type: 'string',
				minLength: 1,
				maxLength: 128,
			},
		},
		license: { type: 'string', nullable: true, maxLength: 1024 },
		isSensitive: { type: 'boolean' },
		localOnly: { type: 'boolean' },
		reviewComment: { type: 'string', nullable: true, maxLength: 1024 },
	},
	required: ['requestId'],
} as const;

@Injectable()
export default class extends Endpoint<typeof meta, typeof paramDef> { // eslint-disable-line import/no-default-export
	private logger: Logger;

	constructor(
		@Inject(DI.emojiRequestsRepository)
		private emojiRequestsRepository: EmojiRequestsRepository,

		@Inject(DI.driveFilesRepository)
		private driveFilesRepository: DriveFilesRepository,

		private driveService: DriveService,
		private customEmojiService: CustomEmojiService,
		private emojiEntityService: EmojiEntityService,
		private emojiRequestEntityService: EmojiRequestEntityService,
		private notificationService: NotificationService,
		loggerService: LoggerService,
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

			const sourceFile = request.file ?? (request.fileId != null ? await this.driveFilesRepository.findOneBy({ id: request.fileId }) : null);
			if (sourceFile == null) {
				throw new ApiError(meta.errors.noSuchFile);
			}
			if (!FILE_TYPE_IMAGE.includes(sourceFile.type) || sourceFile.type === 'image/svg+xml') {
				throw new ApiError(meta.errors.unsupportedFileType);
			}

			const finalName = ps.name ?? request.name;
			const isDuplicate = await this.customEmojiService.checkDuplicate(finalName);
			if (isDuplicate) {
				throw new ApiError(meta.errors.duplicateName);
			}

			const finalCategory = ps.category !== undefined
				? (ps.category?.trim() ? ps.category.trim() : null)
				: (request.category || 'MSJP絵文字');
			const finalAliases = (ps.aliases ?? request.aliases).map(a => a.trim()).filter(a => a.length > 0);
			const finalLicense = ps.license !== undefined
				? (ps.license?.trim() ? ps.license.trim() : null)
				: request.license;
			const finalIsSensitive = ps.isSensitive ?? request.isSensitive;
			const finalLocalOnly = ps.localOnly ?? request.localOnly;
			const finalReviewComment = ps.reviewComment !== undefined
				? (ps.reviewComment?.trim() ? ps.reviewComment.trim() : null)
				: null;

			// Copy to a system-owned DriveFile so user deleting their file does not break the emoji.
			// In local/test environments without public HTTP reachability, fall back cleanly to sourceFile.
			let targetFile: MiDriveFile = sourceFile;
			try {
				targetFile = await this.driveService.uploadFromUrl({
					url: sourceFile.url,
					user: null,
					force: true,
				});
			} catch (err) {
				this.logger.warn(`fallback to applicant drive file for emoji request ${request.id}: ${err instanceof Error ? err.message : String(err)}`);
			}

			const emoji = await this.customEmojiService.add({
				originalUrl: targetFile.url,
				publicUrl: targetFile.webpublicUrl ?? targetFile.url,
				fileType: targetFile.webpublicType ?? targetFile.type,
				name: finalName,
				category: finalCategory,
				aliases: finalAliases,
				host: null,
				license: finalLicense,
				isSensitive: finalIsSensitive,
				localOnly: finalLocalOnly,
				roleIdsThatCanBeUsedThisEmojiAsReaction: [],
			}, me);

			const updatedAt = new Date();
			await this.emojiRequestsRepository.update(request.id, {
				name: finalName,
				category: finalCategory,
				aliases: finalAliases,
				license: finalLicense,
				isSensitive: finalIsSensitive,
				localOnly: finalLocalOnly,
				status: 'approved',
				reviewerId: me.id,
				reviewComment: finalReviewComment,
				registeredEmojiId: emoji.id,
				updatedAt,
			});

			request.name = finalName;
			request.category = finalCategory;
			request.aliases = finalAliases;
			request.license = finalLicense;
			request.isSensitive = finalIsSensitive;
			request.localOnly = finalLocalOnly;
			request.status = 'approved';
			request.reviewerId = me.id;
			request.reviewer = me;
			request.reviewComment = finalReviewComment;
			request.registeredEmojiId = emoji.id;
			request.updatedAt = updatedAt;

			if (request.userId !== me.id) {
				this.notificationService.createNotification(request.userId, 'emojiRequestResolved', {
					requestId: request.id,
					emojiName: finalName,
					decision: 'approved',
					reviewComment: finalReviewComment,
				});
			}

			return {
				request: await this.emojiRequestEntityService.pack(request, { withUser: true }),
				emoji: await this.emojiEntityService.packDetailed(emoji),
			};
		});
		this.logger = loggerService.getLogger('emoji-requests');
	}
}
