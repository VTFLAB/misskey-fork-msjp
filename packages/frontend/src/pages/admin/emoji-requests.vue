<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader :actions="headerActions" :tabs="headerTabs">
	<div class="_spacer" style="--MI_SPACER-w: 940px;">
		<div class="_gaps">
			<MkInfo>{{ i18n.ts._emojiRequests.adminDescription }}</MkInfo>

			<MkSelect v-model="statusFilter" :items="statusFilterItems">
				<template #label>{{ i18n.ts.state }}</template>
			</MkSelect>

			<MkPagination :paginator="paginator" class="_gaps">
				<template #default="{ items }">
					<MkFolder v-for="req in items" :key="req.id" :defaultOpen="req.status === 'pending'">
						<template #icon><i class="ti ti-mood-edit"></i></template>
						<template #label>:{{ req.name }}:</template>
						<template #suffix>{{ statusLabel(req.status) }}</template>
						<template #caption>
							<MkTime :time="req.createdAt"/>
							<template v-if="req.user"> | @{{ req.user.username }}</template>
							<template v-if="req.category"> | {{ req.category }}</template>
						</template>

						<div class="_gaps">
							<div :class="$style.topRow">
								<div v-if="req.file" :class="$style.previews">
									<div :class="[$style.previewBox, $style.checker]">
										<img :src="req.file.url" :alt="req.name" :class="$style.imgLarge"/>
									</div>
									<div :class="[$style.previewBox, $style.light]">
										<img :src="req.file.url" :alt="req.name" :class="$style.imgNote"/>
									</div>
									<div :class="[$style.previewBox, $style.dark]">
										<img :src="req.file.url" :alt="req.name" :class="$style.imgReaction"/>
									</div>
								</div>

								<div :class="$style.metaCol">
									<div>
										<span>{{ i18n.ts._emojiRequests.applicant }}: </span>
										<MkA v-if="req.user" :to="`/admin/user/${req.user.id}`" class="_link">@{{ req.user.username }}</MkA>
										<span v-else>-</span>
									</div>
									<div>
										<span>{{ i18n.ts.createdAt }}: </span>
										<MkTime :time="req.createdAt" mode="detail"/>
									</div>
									<div v-if="req.comment" :class="$style.applicantComment">
										<div :class="$style.subLabel">{{ i18n.ts._emojiRequests.comment }}</div>
										<div>{{ req.comment }}</div>
									</div>
								</div>
							</div>

							<template v-if="req.status === 'pending'">
								<div :class="$style.grid2">
									<MkInput v-model="getDraft(req).name" autocapitalize="off">
										<template #label>{{ i18n.ts._emojiMaker.emojiName }}</template>
									</MkInput>
									<MkInput v-model="getDraft(req).category">
										<template #label>{{ i18n.ts._emojiMaker.emojiCategory }}</template>
									</MkInput>
								</div>

								<div :class="$style.grid2">
									<MkInput v-model="getDraft(req).aliasesText">
										<template #label>{{ i18n.ts._emojiMaker.emojiAliases }}</template>
									</MkInput>
									<MkInput v-model="getDraft(req).license">
										<template #label>{{ i18n.ts._emojiMaker.emojiLicense }}</template>
									</MkInput>
								</div>

								<div :class="$style.switches">
									<MkSwitch v-model="getDraft(req).isSensitive">
										<template #label>{{ i18n.ts._emojiMaker.emojiSensitive }}</template>
									</MkSwitch>
									<MkSwitch v-model="getDraft(req).localOnly">
										<template #label>{{ i18n.ts._emojiMaker.emojiLocalOnly }}</template>
									</MkSwitch>
								</div>

								<MkTextarea v-model="getDraft(req).reviewComment" :placeholder="i18n.ts._emojiRequests.reviewCommentPlaceholder">
									<template #label>{{ i18n.ts._emojiRequests.reviewComment }}</template>
								</MkTextarea>

								<div class="_buttons">
									<MkButton primary rounded @click="approve(req)">
										<i class="ti ti-check"></i> {{ i18n.ts._emojiRequests.approveAndRegister }}
									</MkButton>
									<MkButton danger rounded @click="reject(req)">
										<i class="ti ti-x"></i> {{ i18n.ts._emojiRequests.rejectRequest }}
									</MkButton>
								</div>
							</template>

							<template v-else>
								<div :class="$style.resolvedMeta">
									<div>{{ i18n.ts.state }}: {{ statusLabel(req.status) }}</div>
									<div v-if="req.reviewer">{{ i18n.ts._emojiRequests.reviewer }}: @{{ req.reviewer.username }}</div>
									<div v-if="req.reviewComment">{{ i18n.ts._emojiRequests.reviewComment }}: {{ req.reviewComment }}</div>
								</div>
							</template>
						</div>
					</MkFolder>
				</template>
				<template #empty>
					<div :class="$style.empty">{{ i18n.ts._emojiRequests.adminEmpty }}</div>
				</template>
			</MkPagination>
		</div>
	</div>
</PageWithHeader>
</template>

<script setup lang="ts">
import { computed, markRaw, reactive, ref, watch } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkSelect from '@/components/MkSelect.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkFolder from '@/components/MkFolder.vue';
import MkPagination from '@/components/MkPagination.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { Paginator } from '@/utility/paginator.js';
import { fetchCustomEmojis } from '@/custom-emojis.js';

type RequestStatus = 'pending' | 'approved' | 'rejected';
type AdminEmojiRequest = Misskey.entities.AdminEmojiRequestsListResponse[number];

type Draft = {
	name: string;
	category: string;
	aliasesText: string;
	license: string;
	isSensitive: boolean;
	localOnly: boolean;
	reviewComment: string;
};

const router = useRouter();
const statusFilter = ref<RequestStatus | 'all'>('pending');

const statusFilterItems = computed(() => [
	{ label: i18n.ts._emojiRequests._status.pending, value: 'pending' as const },
	{ label: i18n.ts._emojiRequests._status.approved, value: 'approved' as const },
	{ label: i18n.ts._emojiRequests._status.rejected, value: 'rejected' as const },
	{ label: i18n.ts.all, value: 'all' as const },
]);

const paginator = markRaw(new Paginator('admin/emoji-requests/list', {
	limit: 20,
	computedParams: computed(() => ({
		status: statusFilter.value === 'all' ? undefined : statusFilter.value,
	})),
}));

const drafts = reactive(new Map<string, Draft>());

function createDraft(req: AdminEmojiRequest): Draft {
	return reactive({
		name: req.name,
		category: req.category ?? 'MSJP絵文字',
		aliasesText: req.aliases.join(' '),
		license: req.license ?? '',
		isSensitive: req.isSensitive,
		localOnly: req.localOnly,
		reviewComment: req.reviewComment ?? '',
	});
}

watch(paginator.items, (items) => {
	for (const req of items) {
		if (!drafts.has(req.id)) {
			drafts.set(req.id, createDraft(req));
		}
	}
}, { immediate: true });

function getDraft(req: AdminEmojiRequest): Draft {
	let draft = drafts.get(req.id);
	if (!draft) {
		draft = createDraft(req);
		drafts.set(req.id, draft);
	}
	return draft;
}

function statusLabel(status: RequestStatus): string {
	switch (status) {
		case 'pending': return i18n.ts._emojiRequests._status.pending;
		case 'approved': return i18n.ts._emojiRequests._status.approved;
		case 'rejected': return i18n.ts._emojiRequests._status.rejected;
	}
}

async function approve(req: AdminEmojiRequest) {
	const draft = getDraft(req);
	const finalName = draft.name.trim();
	const { canceled } = await os.confirm({
		type: 'question',
		text: i18n.tsx._emojiRequests.confirmApprove({ name: finalName }),
	});
	if (canceled) return;

	const aliases = draft.aliasesText
		.split(/[\s,]+/)
		.map(s => s.trim())
		.filter(s => s.length > 0);

	await os.apiWithDialog('admin/emoji-requests/approve', {
		requestId: req.id,
		name: finalName,
		category: draft.category.trim() || null,
		aliases,
		license: draft.license.trim() || null,
		isSensitive: draft.isSensitive,
		localOnly: draft.localOnly,
		reviewComment: draft.reviewComment.trim() || null,
	});
	await fetchCustomEmojis(true);
	await os.alert({
		type: 'success',
		text: i18n.tsx._emojiRequests.approvedDone({ name: finalName }),
	});
	drafts.delete(req.id);
	paginator.reload();
}

async function reject(req: AdminEmojiRequest) {
	const draft = getDraft(req);
	const { canceled } = await os.confirm({
		type: 'warning',
		text: i18n.tsx._emojiRequests.confirmReject({ name: req.name }),
	});
	if (canceled) return;

	await os.apiWithDialog('admin/emoji-requests/reject', {
		requestId: req.id,
		reviewComment: draft.reviewComment.trim() || null,
	});
	await os.alert({
		type: 'success',
		text: i18n.tsx._emojiRequests.rejectedDone({ name: req.name }),
	});
	drafts.delete(req.id);
	paginator.reload();
}

const headerActions = computed(() => [{
	icon: 'ti ti-icons',
	text: i18n.ts.customEmojis,
	handler: () => {
		router.push('/admin/emojis2');
	},
}]);

const headerTabs = computed(() => []);

definePage(() => ({
	title: i18n.ts._emojiRequests.adminTitle,
	icon: 'ti ti-inbox',
}));
</script>

<style lang="scss" module>
.topRow {
	display: flex;
	gap: 16px;
	flex-wrap: wrap;
	align-items: flex-start;
}

.previews {
	display: flex;
	align-items: flex-end;
	gap: 8px;
}

.previewBox {
	display: grid;
	place-items: center;
	border-radius: 8px;
	border: 1px solid var(--MI_THEME-divider);
	padding: 6px;
}

.checker {
	background-image:
		linear-gradient(45deg, rgb(128 128 128 / 15%) 25%, transparent 25%),
		linear-gradient(-45deg, rgb(128 128 128 / 15%) 25%, transparent 25%),
		linear-gradient(45deg, transparent 75%, rgb(128 128 128 / 15%) 75%),
		linear-gradient(-45deg, transparent 75%, rgb(128 128 128 / 15%) 75%);
	background-size: 12px 12px;
	background-position: 0 0, 0 6px, 6px -6px, -6px 0;
}

.light {
	background: #f5f5f5;
}

.dark {
	background: #1c1c1e;
}

.imgLarge {
	width: 96px;
	height: 96px;
	object-fit: contain;
}

.imgNote {
	width: 28px;
	height: 28px;
	object-fit: contain;
}

.imgReaction {
	width: 22px;
	height: 22px;
	object-fit: contain;
}

.metaCol {
	flex: 1;
	min-width: 220px;
	display: flex;
	flex-direction: column;
	gap: 6px;
	font-size: 0.9em;
}

.applicantComment {
	padding: 8px 10px;
	border-radius: 8px;
	background: var(--MI_THEME-bg);
	white-space: pre-wrap;
}

.subLabel {
	font-size: 0.82em;
	opacity: 0.75;
	margin-bottom: 2px;
}

.grid2 {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
	gap: 10px;
}

.switches {
	display: flex;
	flex-wrap: wrap;
	gap: 16px;
}

.resolvedMeta {
	font-size: 0.9em;
	opacity: 0.85;
	display: flex;
	flex-direction: column;
	gap: 4px;
}

.empty {
	text-align: center;
	padding: 28px 0;
	opacity: 0.7;
}
</style>
