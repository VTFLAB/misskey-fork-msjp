/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

process.env.NODE_ENV = 'test';

import * as assert from 'assert';
import { describe, beforeAll, test } from 'vitest';
import { api, castAsError, signup, uploadFile } from '../utils.js';
import type * as misskey from 'misskey-js';

describe('カスタム絵文字申請・承認 API', () => {
	let admin: misskey.entities.SignupResponse;
	let alice: misskey.entities.SignupResponse;
	let bob: misskey.entities.SignupResponse;

	beforeAll(async () => {
		admin = await signup({ username: 'admin_emoji_req' });
		alice = await signup({ username: 'alice_emoji_req' });
		bob = await signup({ username: 'bob_emoji_req' });
	}, 1000 * 60 * 2);

	test('絵文字申請を送信できる (デフォルトカテゴリ MSJP絵文字)', async () => {
		const file = (await uploadFile(alice)).body!;
		const res = await api('emoji-requests/create', {
			name: 'msjp_test_one',
			fileId: file.id,
			aliases: ['test', 'sample'],
			comment: 'よろしくお願いします',
		}, alice);
		assert.strictEqual(res.status, 200);
		assert.strictEqual(res.body.name, 'msjp_test_one');
		assert.strictEqual(res.body.category, 'MSJP絵文字');
		assert.strictEqual(res.body.status, 'pending');
		assert.deepStrictEqual(res.body.aliases, ['test', 'sample']);
	});

	test('未認証では申請できない', async () => {
		const res = await api('emoji-requests/create', {
			name: 'unauth_emoji',
			fileId: '0000000000',
		});
		assert.strictEqual(res.status, 401);
	});

	test('他人の Drive ファイルや SVG は申請できない', async () => {
		const bobFile = (await uploadFile(bob)).body!;
		const otherFileRes = await api('emoji-requests/create', {
			name: 'other_file_emoji',
			fileId: bobFile.id,
		}, alice);
		assert.strictEqual(otherFileRes.status, 400);
		assert.strictEqual(castAsError(otherFileRes.body as any).error.code, 'NO_SUCH_FILE');

		const svgFile = (await uploadFile(alice, { path: 'image.svg' })).body!;
		const svgRes = await api('emoji-requests/create', {
			name: 'svg_emoji',
			fileId: svgFile.id,
		}, alice);
		assert.strictEqual(svgRes.status, 400);
		assert.strictEqual(castAsError(svgRes.body as any).error.code, 'UNSUPPORTED_FILE_TYPE');
	});

	test('承認待ちの重複名・不正な絵文字名は拒否される', async () => {
		const file = (await uploadFile(bob)).body!;
		const dupRes = await api('emoji-requests/create', {
			name: 'msjp_test_one',
			fileId: file.id,
		}, bob);
		assert.strictEqual(dupRes.status, 400);
		assert.strictEqual(castAsError(dupRes.body as any).error.code, 'DUPLICATE_PENDING_NAME');

		const invalidRes = await api('emoji-requests/create', {
			name: 'invalid-name!',
			fileId: file.id,
		}, bob);
		assert.strictEqual(invalidRes.status, 400);
	});

	test('自分の申請一覧のみ取得でき、承認待ち申請を取り下げられる', async () => {
		const file = (await uploadFile(bob)).body!;
		const created = await api('emoji-requests/create', {
			name: 'bob_cancel_target',
			fileId: file.id,
		}, bob);
		assert.strictEqual(created.status, 200);

		const aliceList = await api('emoji-requests/list', { limit: 100 }, alice);
		assert.strictEqual(aliceList.status, 200);
		assert.ok(aliceList.body.some(r => r.name === 'msjp_test_one'));
		assert.ok(!aliceList.body.some(r => r.name === 'bob_cancel_target'));

		const stealCancel = await api('emoji-requests/cancel', { requestId: created.body.id }, alice);
		assert.strictEqual(stealCancel.status, 400);
		assert.strictEqual(castAsError(stealCancel.body as any).error.code, 'NO_SUCH_REQUEST');

		const bobCancel = await api('emoji-requests/cancel', { requestId: created.body.id }, bob);
		assert.strictEqual(bobCancel.status, 200);
	});

	test('権限のないユーザーは管理 API を使えない', async () => {
		const res = await api('admin/emoji-requests/list', {}, bob);
		assert.strictEqual(res.status, 403);
	});

	test('管理者が申請を承認するとカスタム絵文字に登録され申請者へ通知される', async () => {
		// 新着通知が管理者へ届くことも確認
		let notifiedAdmin = false;
		for (let i = 0; i < 10 && !notifiedAdmin; i++) {
			await new Promise(resolve => setTimeout(resolve, 300));
			const ns = await api('i/notifications', { limit: 50 }, admin);
			notifiedAdmin = ns.body.some(n => n.type === 'emojiRequestReceived' && n.emojiName === 'msjp_test_one');
		}
		assert.ok(notifiedAdmin, 'admin should receive emojiRequestReceived notification');

		const listRes = await api('admin/emoji-requests/list', { status: 'pending', limit: 100 }, admin);
		assert.strictEqual(listRes.status, 200);
		const target = listRes.body.find(r => r.name === 'msjp_test_one');
		assert.ok(target);

		const approveRes = await api('admin/emoji-requests/approve', {
			requestId: target.id,
			reviewComment: '採用しました',
		}, admin);
		assert.strictEqual(approveRes.status, 200);
		assert.strictEqual(approveRes.body.request.status, 'approved');
		assert.strictEqual(approveRes.body.emoji.name, 'msjp_test_one');
		assert.strictEqual(approveRes.body.emoji.category, 'MSJP絵文字');

		const emojisRes = await api('emojis', {});
		assert.strictEqual(emojisRes.status, 200);
		assert.ok(emojisRes.body.emojis.some(e => e.name === 'msjp_test_one' && e.category === 'MSJP絵文字'));

		// 登録済みと同じ名前では新規申請できない
		const file = (await uploadFile(bob)).body!;
		const dupAfterApprove = await api('emoji-requests/create', {
			name: 'msjp_test_one',
			fileId: file.id,
		}, bob);
		assert.strictEqual(dupAfterApprove.status, 400);
		assert.strictEqual(castAsError(dupAfterApprove.body as any).error.code, 'DUPLICATE_NAME');

		// 申請者への通知確認
		let notifiedAlice = false;
		for (let i = 0; i < 10 && !notifiedAlice; i++) {
			await new Promise(resolve => setTimeout(resolve, 300));
			const ns = await api('i/notifications', { limit: 50 }, alice);
			notifiedAlice = ns.body.some(n => n.type === 'emojiRequestResolved' && n.requestId === target.id && n.decision === 'approved');
		}
		assert.ok(notifiedAlice, 'applicant should receive emojiRequestResolved approved notification');
	});

	test('管理者が申請を却下すると理由付きで却下され通知される', async () => {
		const file = (await uploadFile(bob)).body!;
		const created = await api('emoji-requests/create', {
			name: 'msjp_reject_me',
			fileId: file.id,
		}, bob);
		assert.strictEqual(created.status, 200);

		const rejectRes = await api('admin/emoji-requests/reject', {
			requestId: created.body.id,
			reviewComment: '視認性が低いため調整してください',
		}, admin);
		assert.strictEqual(rejectRes.status, 200);
		assert.strictEqual(rejectRes.body.status, 'rejected');
		assert.strictEqual(rejectRes.body.reviewComment, '視認性が低いため調整してください');

		let notifiedBob = false;
		for (let i = 0; i < 10 && !notifiedBob; i++) {
			await new Promise(resolve => setTimeout(resolve, 300));
			const ns = await api('i/notifications', { limit: 50 }, bob);
			notifiedBob = ns.body.some(n => n.type === 'emojiRequestResolved' && n.requestId === created.body.id && n.decision === 'rejected');
		}
		assert.ok(notifiedBob, 'applicant should receive emojiRequestResolved rejected notification');
	});
});
