/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export const packedEmojiRequestSchema = {
	type: 'object',
	properties: {
		id: {
			type: 'string',
			optional: false, nullable: false,
			format: 'id',
			example: 'xxxxxxxxxx',
		},
		createdAt: {
			type: 'string',
			optional: false, nullable: false,
			format: 'date-time',
		},
		updatedAt: {
			type: 'string',
			optional: false, nullable: true,
			format: 'date-time',
		},
		name: {
			type: 'string',
			optional: false, nullable: false,
		},
		category: {
			type: 'string',
			optional: false, nullable: true,
		},
		aliases: {
			type: 'array',
			optional: false, nullable: false,
			items: {
				type: 'string',
				optional: false, nullable: false,
			},
		},
		license: {
			type: 'string',
			optional: false, nullable: true,
		},
		isSensitive: {
			type: 'boolean',
			optional: false, nullable: false,
		},
		localOnly: {
			type: 'boolean',
			optional: false, nullable: false,
		},
		comment: {
			type: 'string',
			optional: false, nullable: true,
		},
		status: {
			type: 'string',
			optional: false, nullable: false,
			enum: ['pending', 'approved', 'rejected'],
		},
		reviewComment: {
			type: 'string',
			optional: false, nullable: true,
		},
		registeredEmojiId: {
			type: 'string',
			optional: false, nullable: true,
			format: 'id',
		},
		file: {
			type: 'object',
			optional: false, nullable: true,
			ref: 'DriveFile',
		},
		user: {
			type: 'object',
			optional: true, nullable: true,
			ref: 'UserLite',
		},
		reviewer: {
			type: 'object',
			optional: true, nullable: true,
			ref: 'UserLite',
		},
	},
} as const;
