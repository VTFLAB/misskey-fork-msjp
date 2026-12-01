/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { Entity, Index, JoinColumn, Column, ManyToOne, PrimaryColumn } from 'typeorm';
import { id } from './util/id.js';
import { MiUser } from './User.js';
import { MiDriveFile } from './DriveFile.js';

export const emojiRequestStatuses = ['pending', 'approved', 'rejected'] as const;

@Entity('emoji_request')
export class MiEmojiRequest {
	@PrimaryColumn(id())
	public id: string;

	@Index()
	@Column({
		...id(),
		comment: 'The ID of applicant.',
	})
	public userId: MiUser['id'];

	@ManyToOne(type => MiUser, {
		onDelete: 'CASCADE',
	})
	@JoinColumn()
	public user: MiUser | null;

	@Column({
		...id(),
		nullable: true,
		comment: 'The ID of DriveFile.',
	})
	public fileId: MiDriveFile['id'] | null;

	@ManyToOne(type => MiDriveFile, {
		onDelete: 'SET NULL',
	})
	@JoinColumn()
	public file: MiDriveFile | null;

	@Column('varchar', {
		length: 128,
	})
	public name: string;

	@Column('varchar', {
		length: 128,
		nullable: true,
	})
	public category: string | null;

	@Column('varchar', {
		array: true,
		length: 128,
		default: '{}',
	})
	public aliases: string[];

	@Column('varchar', {
		length: 1024,
		nullable: true,
	})
	public license: string | null;

	@Column('boolean', {
		default: false,
	})
	public isSensitive: boolean;

	@Column('boolean', {
		default: false,
	})
	public localOnly: boolean;

	@Column('varchar', {
		length: 1024,
		nullable: true,
	})
	public comment: string | null;

	@Index()
	@Column('varchar', {
		length: 16,
		default: 'pending',
		comment: 'pending | approved | rejected',
	})
	public status: typeof emojiRequestStatuses[number];

	@Column({
		...id(),
		nullable: true,
		comment: 'The ID of reviewer.',
	})
	public reviewerId: MiUser['id'] | null;

	@ManyToOne(type => MiUser, {
		onDelete: 'SET NULL',
	})
	@JoinColumn()
	public reviewer: MiUser | null;

	@Column('varchar', {
		length: 1024,
		nullable: true,
	})
	public reviewComment: string | null;

	@Column({
		...id(),
		nullable: true,
		comment: 'The ID of registered Emoji.',
	})
	public registeredEmojiId: string | null;

	@Column('timestamp with time zone', {
		nullable: true,
	})
	public updatedAt: Date | null;

	constructor(data: Partial<MiEmojiRequest>) {
		if (data == null) return;

		for (const [k, v] of Object.entries(data)) {
			(this as any)[k] = v;
		}
	}
}
