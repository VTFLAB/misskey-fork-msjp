<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<div class="_spacer" style="--MI_SPACER-w: 780px;">
	<div class="_gaps">
		<MkInfo v-if="$i == null">{{ i18n.ts._emojiMaker.loginRequiredToSubmit }}</MkInfo>

		<MkPagination v-else :paginator="paginator" class="_gaps">
			<template #default="{ items }">
				<section v-for="req in items" :key="req.id" class="_panel" :class="$style.item">
					<div :class="$style.row">
						<img v-if="req.file" :src="req.file.url" :alt="req.name" :class="$style.preview"/>
						<div :class="$style.body">
							<div :class="$style.header">
								<span class="_monospace" :class="$style.name">:{{ req.name }}:</span>
								<span :class="[$style.badge, $style[`status_${req.status}`]]">
									{{ statusLabel(req.status) }}
								</span>
							</div>
							<div :class="$style.meta">
								<span>{{ req.category || i18n.ts.other }}</span>
								<span v-if="req.aliases.length > 0"> / {{ req.aliases.join(', ') }}</span>
								<span> / <MkTime :time="req.createdAt" mode="detail"/></span>
							</div>
							<div v-if="req.comment" :class="$style.comment">{{ req.comment }}</div>
							<div v-if="req.reviewComment" :class="$style.reviewBox">
								<div :class="$style.reviewTitle">{{ i18n.ts._emojiRequests.reviewComment }}</div>
								<div>{{ req.reviewComment }}</div>
							</div>
						</div>
						<div v-if="req.status === 'pending'">
							<MkButton small danger @click="cancelReq(req)">
								<i class="ti ti-x"></i> {{ i18n.ts._emojiRequests.cancelRequest }}
							</MkButton>
						</div>
					</div>
				</section>
			</template>
			<template #empty>
				<div :class="$style.empty">{{ i18n.ts._emojiRequests.myRequestsEmpty }}</div>
			</template>
		</MkPagination>
	</div>
</div>
</template>

<script setup lang="ts">
import { markRaw } from 'vue';
import * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkPagination from '@/components/MkPagination.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { Paginator } from '@/utility/paginator.js';

type EmojiRequest = Misskey.entities.EmojiRequestsListResponse[number];

const paginator = markRaw(new Paginator('emoji-requests/list', {
	limit: 20,
}));

function statusLabel(status: EmojiRequest['status']): string {
	switch (status) {
		case 'pending': return i18n.ts._emojiRequests._status.pending;
		case 'approved': return i18n.ts._emojiRequests._status.approved;
		case 'rejected': return i18n.ts._emojiRequests._status.rejected;
	}
}

async function cancelReq(req: EmojiRequest) {
	const { canceled } = await os.confirm({
		type: 'warning',
		text: i18n.tsx._emojiRequests.confirmCancel({ name: req.name }),
	});
	if (canceled) return;
	await os.apiWithDialog('emoji-requests/cancel', { requestId: req.id });
	paginator.reload();
}

defineExpose({
	reload: () => paginator.reload(),
});
</script>

<style lang="scss" module>
.item {
	padding: 14px;
}

.row {
	display: flex;
	align-items: flex-start;
	gap: 14px;
	flex-wrap: wrap;
}

.preview {
	width: 64px;
	height: 64px;
	object-fit: contain;
	border-radius: 8px;
	background: var(--MI_THEME-bg);
	padding: 4px;
	flex-shrink: 0;
}

.body {
	flex: 1;
	min-width: 200px;
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.header {
	display: flex;
	align-items: center;
	gap: 8px;
	flex-wrap: wrap;
}

.name {
	font-weight: 700;
}

.badge {
	font-size: 0.78em;
	padding: 2px 8px;
	border-radius: 999px;
	background: var(--MI_THEME-bg);
}

.status_pending {
	color: var(--MI_THEME-warn);
}

.status_approved {
	color: var(--MI_THEME-success);
}

.status_rejected {
	color: var(--MI_THEME-error);
}

.meta {
	font-size: 0.84em;
	opacity: 0.75;
}

.comment {
	font-size: 0.9em;
	white-space: pre-wrap;
}

.reviewBox {
	padding: 8px 10px;
	border-radius: 8px;
	background: var(--MI_THEME-bg);
	font-size: 0.88em;
}

.reviewTitle {
	font-weight: 700;
	font-size: 0.85em;
	opacity: 0.8;
	margin-bottom: 2px;
}

.empty {
	text-align: center;
	padding: 28px 0;
	opacity: 0.7;
}
</style>
