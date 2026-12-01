<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<MkModalWindow
	ref="dialogEl"
	:width="560"
	:height="660"
	:withOkButton="false"
	@close="close"
	@closed="emit('closed')"
>
	<template #header><i class="ti ti-send"></i> {{ i18n.ts._emojiMaker.submitDialogTitle }}</template>

	<div class="_spacer _gaps_s" style="--MI_SPACER-w: 520px;">
		<div :class="$style.previewCard">
			<img :src="previewUrl" alt="" :class="$style.previewImg"/>
			<div :class="$style.fileMeta">
				<div>{{ mime }}</div>
				<div>{{ formatBytes(blob.size) }}</div>
			</div>
		</div>

		<template v-if="$i == null">
			<MkInfo warn>{{ i18n.ts._emojiMaker.loginRequiredToSubmit }}</MkInfo>
			<div class="_buttonsCenter">
				<MkButton primary rounded @click="openSignin">{{ i18n.ts.login }}</MkButton>
			</div>
		</template>

		<template v-else>
			<MkInput v-model="name" :placeholder="i18n.ts._emojiMaker.emojiNamePlaceholder" autocapitalize="off">
				<template #label>{{ i18n.ts._emojiMaker.emojiName }}</template>
				<template v-if="nameError" #caption>
					<span :class="$style.errorText">{{ nameError }}</span>
				</template>
			</MkInput>

			<MkInput v-model="category">
				<template #label>{{ i18n.ts._emojiMaker.emojiCategory }}</template>
			</MkInput>

			<MkInput v-model="aliasesText" :placeholder="i18n.ts._emojiMaker.emojiAliasesPlaceholder">
				<template #label>{{ i18n.ts._emojiMaker.emojiAliases }}</template>
			</MkInput>

			<MkInput v-model="license" :placeholder="i18n.ts._emojiMaker.emojiLicensePlaceholder">
				<template #label>{{ i18n.ts._emojiMaker.emojiLicense }}</template>
			</MkInput>

			<div :class="$style.switches">
				<MkSwitch v-model="isSensitive">
					<template #label>{{ i18n.ts._emojiMaker.emojiSensitive }}</template>
				</MkSwitch>
				<MkSwitch v-model="localOnly">
					<template #label>{{ i18n.ts._emojiMaker.emojiLocalOnly }}</template>
				</MkSwitch>
			</div>

			<MkTextarea v-model="comment" :placeholder="i18n.ts._emojiMaker.requestCommentPlaceholder">
				<template #label>{{ i18n.ts._emojiMaker.requestComment }}</template>
			</MkTextarea>

			<div class="_buttons">
				<MkButton primary rounded :disabled="!canSubmit || submitting" @click="submitRequest">
					<i class="ti ti-send"></i> {{ i18n.ts._emojiMaker.submitSend }}
				</MkButton>
				<MkButton v-if="canDirectManage" rounded :disabled="!canSubmit || submitting" @click="registerDirectAdmin">
					<i class="ti ti-shield-check"></i> {{ i18n.ts._emojiMaker.registerDirectAdmin }}
				</MkButton>
			</div>
		</template>
	</div>
</MkModalWindow>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, useTemplateRef } from 'vue';
import MkModalWindow from '@/components/MkModalWindow.vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkTextarea from '@/components/MkTextarea.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import MkInfo from '@/components/MkInfo.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { $i } from '@/i.js';
import { uploadFile } from '@/utility/drive.js';
import { misskeyApi } from '@/utility/misskey-api.js';
import { customEmojisMap, fetchCustomEmojis } from '@/custom-emojis.js';

const props = defineProps<{
	blob: Blob;
	mime: string;
	ext: string;
	initialName?: string;
}>();

const emit = defineEmits<{
	(ev: 'submitted'): void;
	(ev: 'closed'): void;
}>();

const dialogEl = useTemplateRef('dialogEl');
const previewUrl = URL.createObjectURL(props.blob);

const sanitizedInitial = (props.initialName || '')
	.toLowerCase()
	.replace(/[^a-z0-9_]+/g, '_')
	.replace(/^_+|_+$/g, '');

const name = ref(sanitizedInitial || 'msjp_custom_emoji');
const category = ref('MSJP絵文字');
const aliasesText = ref('');
const license = ref('');
const isSensitive = ref(false);
const localOnly = ref(false);
const comment = ref('');
const submitting = ref(false);

const canDirectManage = computed(() =>
	$i != null && ($i.isAdmin || $i.policies.canManageCustomEmojis),
);

const nameError = computed(() => {
	const trimmed = name.value.trim();
	if (!trimmed || !/^[a-zA-Z0-9_]+$/.test(trimmed)) {
		return i18n.ts._emojiMaker.emojiNameInvalid;
	}
	if (customEmojisMap.has(trimmed)) {
		return i18n.ts._emojiMaker.emojiNameDuplicate;
	}
	return null;
});

const canSubmit = computed(() => nameError.value === null);

function close() {
	dialogEl.value?.close();
}

function formatBytes(n: number): string {
	if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(2)} MB`;
	if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
	return `${n} B`;
}

function parseAliases(): string[] {
	return aliasesText.value
		.split(/[\s,]+/)
		.map(s => s.trim())
		.filter(s => s.length > 0);
}

async function openSignin() {
	const { dispose } = await os.popupAsyncWithDialog(
		import('@/components/MkSigninDialog.vue').then(x => x.default),
		{ autoSet: true },
		{ closed: () => dispose() },
	);
}

async function submitRequest() {
	if (!canSubmit.value || submitting.value) return;
	submitting.value = true;
	try {
		const emojiName = name.value.trim();
		const uploadName = `${emojiName}.${props.ext}`;
		const file = new File([props.blob], uploadName, { type: props.mime });
		const { filePromise } = uploadFile(file, {
			name: uploadName,
			isSensitive: isSensitive.value,
		});
		const driveFile = await filePromise;

		await os.apiWithDialog('emoji-requests/create', {
			name: emojiName,
			fileId: driveFile.id,
			category: category.value.trim() || 'MSJP絵文字',
			aliases: parseAliases(),
			license: license.value.trim() || null,
			isSensitive: isSensitive.value,
			localOnly: localOnly.value,
			comment: comment.value.trim() || null,
		});

		await os.alert({
			type: 'success',
			text: i18n.tsx._emojiMaker.submittedSuccess({ name: emojiName }),
		});
		emit('submitted');
		close();
	} catch (err) {
		if (err instanceof Error && err.message) {
			os.alert({ type: 'error', text: err.message });
		}
	} finally {
		submitting.value = false;
	}
}

async function registerDirectAdmin() {
	if (!canSubmit.value || submitting.value || !canDirectManage.value) return;
	submitting.value = true;
	try {
		const emojiName = name.value.trim();
		const uploadName = `${emojiName}.${props.ext}`;
		const file = new File([props.blob], uploadName, { type: props.mime });
		const { filePromise } = uploadFile(file, {
			name: uploadName,
			isSensitive: isSensitive.value,
		});
		const driveFile = await filePromise;

		await misskeyApi('admin/emoji/add', {
			name: emojiName,
			fileId: driveFile.id,
			category: category.value.trim() || 'MSJP絵文字',
			aliases: parseAliases(),
			license: license.value.trim() || null,
			isSensitive: isSensitive.value,
			localOnly: localOnly.value,
			roleIdsThatCanBeUsedThisEmojiAsReaction: [],
		});
		await fetchCustomEmojis(true);
		await os.alert({
			type: 'success',
			text: i18n.tsx._emojiMaker.registeredDirectSuccess({ name: emojiName }),
		});
		emit('submitted');
		close();
	} catch (err) {
		if (err instanceof Error && err.message) {
			os.alert({ type: 'error', text: err.message });
		}
	} finally {
		submitting.value = false;
	}
}

onUnmounted(() => {
	URL.revokeObjectURL(previewUrl);
});
</script>

<style lang="scss" module>
.previewCard {
	display: flex;
	align-items: center;
	gap: 14px;
	padding: 12px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-bg);
}

.previewImg {
	width: 72px;
	height: 72px;
	object-fit: contain;
	border-radius: 8px;
}

.fileMeta {
	font-size: 0.85em;
	opacity: 0.8;
}

.switches {
	display: flex;
	flex-wrap: wrap;
	gap: 16px;
}

.errorText {
	color: var(--MI_THEME-error);
}
</style>
