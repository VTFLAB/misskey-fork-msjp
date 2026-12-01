<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<SearchMarker path="/settings/pet" :label="i18n.ts._codexPet.title" :keywords="['pet', 'codex', 'companion', 'diorama']" icon="ti ti-paw">
	<div class="_gaps_m">
		<MkInfo>{{ i18n.ts._codexPet.settingsCaption }}</MkInfo>

		<FormSection first>
			<template #label><i class="ti ti-sparkles"></i> {{ i18n.ts._codexPet.previewTitle }}</template>

			<div class="_gaps_s">
				<div
					ref="previewStageEl"
					:class="[$style.previewStage, previewDiorama === 'minimal' ? $style.previewMinimal : $style.previewFramed]"
					:style="previewStageStyle"
					@pointermove="onPreviewPointerMove"
					@pointerleave="onPreviewPointerLeave"
				>
					<div v-if="codexPetState.settings.speechBubbleEnabled && codexPetState.currentSpeech" :class="$style.previewBubble">
						<MkCodexPetBubble :speech="codexPetState.currentSpeech" @close="dismissPetSpeech"/>
					</div>

					<MkCodexPetSprite
						:src="activePet.spriteUrl"
						:spriteVersion="activePet.spriteVersionNumber"
						:rowName="previewRow"
						:lookDirection="previewLookDirection"
						:width="previewSpriteWidth"
						:height="previewSpriteHeight"
					/>

					<div v-if="lookTestEnabled && activePet.spriteVersionNumber === 2 && previewLookDirection != null" :class="$style.lookBadge">
						{{ i18n.tsx._codexPet.previewLookAngle({ deg: String(previewLookDirection * 22.5), row: previewLookCell.row, col: previewLookCell.col }) }}
					</div>
				</div>

				<div :class="$style.previewControls">
					<MkSelect v-model="previewDiorama" :items="dioramaItems" inline/>
					<MkButton small @click="triggerTestSpeech">
						<i class="ti ti-message-circle"></i> {{ i18n.ts._codexPet.previewTestSpeech }}
					</MkButton>
					<MkButton
						v-if="activePet.spriteVersionNumber === 2"
						small
						:primary="lookTestEnabled"
						@click="toggleLookTest"
					>
						<i class="ti ti-eye"></i> {{ i18n.ts._codexPet.previewLookTest }}
					</MkButton>
				</div>

				<div :class="$style.rowButtons">
					<MkButton
						v-for="item in rowButtons"
						:key="item.row"
						small
						:primary="!lookTestEnabled && previewRow === item.row"
						@click="selectPreviewRow(item.row)"
					>
						{{ item.label }}
					</MkButton>
				</div>
			</div>
		</FormSection>

		<FormSection>
			<template #label><i class="ti ti-adjustments"></i> {{ i18n.ts.general }}</template>

			<div class="_gaps_s">
				<MkSwitch v-model="floatingEnabled">
					<template #label>{{ i18n.ts._codexPet.floatingEnabled }}</template>
					<template #caption>{{ i18n.ts._codexPet.floatingEnabledCaption }}</template>
				</MkSwitch>

				<MkRange
					v-model="scaleValue"
					:min="0.5"
					:max="1.5"
					:step="0.05"
					:textConverter="(v: number) => `${Math.round(v * 100)}%`"
					@dragEnded="commitScale"
				>
					<template #label>{{ i18n.ts._codexPet.scale }} ({{ Math.round(scaleValue * 100) }}%)</template>
				</MkRange>

				<MkSwitch v-model="wanderEnabled">
					<template #label>{{ i18n.ts._codexPet.wanderEnabled }}</template>
					<template #caption>{{ i18n.ts._codexPet.wanderEnabledCaption }}</template>
				</MkSwitch>

				<MkSwitch v-model="lookAtCursor">
					<template #label>{{ i18n.ts._codexPet.lookAtCursor }}</template>
					<template #caption>{{ i18n.ts._codexPet.lookAtCursorCaption }}</template>
				</MkSwitch>

				<MkSwitch v-model="reactToMisskeyEvents">
					<template #label>{{ i18n.ts._codexPet.reactToMisskeyEvents }}</template>
					<template #caption>{{ i18n.ts._codexPet.reactToMisskeyEventsCaption }}</template>
				</MkSwitch>

				<MkSwitch v-model="speechBubbleEnabled">
					<template #label>{{ i18n.ts._codexPet.speechBubbleEnabled }}</template>
					<template #caption>{{ i18n.ts._codexPet.speechBubbleEnabledCaption }}</template>
				</MkSwitch>

				<MkSelect v-model="widgetDefaultDiorama" :items="dioramaItems">
					<template #label>{{ i18n.ts._codexPet.widgetDefaultDiorama }}</template>
				</MkSelect>
			</div>
		</FormSection>

		<FormSection>
			<template #label>
				<i class="ti ti-paw"></i> {{ i18n.ts._codexPet.petListTitle }}
				<span :class="$style.countTag">({{ i18n.tsx._codexPet.customPetCount({ n: codexPetState.customPets.length }) }})</span>
			</template>

			<div :class="$style.petGrid">
				<div
					v-for="pet in allCodexPets"
					:key="pet.id"
					class="_panel"
					:class="[$style.petCard, { [$style.petCardActive]: pet.id === activePet.id }]"
				>
					<div :class="$style.petThumb">
						<MkCodexPetSprite
							:src="pet.spriteUrl"
							:spriteVersion="pet.spriteVersionNumber"
							rowName="idle"
							:width="76"
							:height="82"
							:paused="pet.id !== activePet.id"
						/>
					</div>
					<div :class="$style.petMeta">
						<div :class="$style.petNameRow">
							<span :class="$style.petName">{{ pet.displayName }}</span>
						</div>
						<div :class="$style.petBadges">
							<span :class="$style.badge">
								{{ pet.spriteVersionNumber === 2 ? i18n.ts._codexPet.versionV2 : i18n.ts._codexPet.versionV1 }}
							</span>
							<span :class="$style.badge">
								{{ pet.builtin ? i18n.ts._codexPet.builtinBadge : i18n.ts._codexPet.driveSyncedBadge }}
							</span>
						</div>
						<div v-if="pet.description" :class="$style.petDesc">{{ pet.description }}</div>
						<div :class="$style.petActions">
							<MkButton
								small
								:primary="pet.id !== activePet.id"
								:disabled="pet.id === activePet.id"
								@click="selectActivePet(pet.id)"
							>
								{{ pet.id === activePet.id ? i18n.ts._codexPet.inUse : i18n.ts._codexPet.selectPet }}
							</MkButton>
							<MkButton
								v-if="!pet.builtin"
								small
								danger
								@click="confirmDeletePet(pet)"
							>
								{{ i18n.ts._codexPet.deletePet }}
							</MkButton>
						</div>
					</div>
				</div>
			</div>
		</FormSection>

		<FormSection>
			<template #label><i class="ti ti-upload"></i> {{ i18n.ts._codexPet.importTitle }}</template>

			<div class="_gaps_s">
				<MkInfo v-if="$i == null" warn>{{ i18n.ts._codexPet.importLoginRequired }}</MkInfo>

				<div>{{ i18n.ts._codexPet.importDescription }}</div>

				<div class="_panel" :class="$style.guideBox">
					<div :class="$style.guideHeader">
						<i class="ti ti-sparkles" :class="$style.guideIcon"></i>
						<span :class="$style.guideTitle">{{ i18n.ts._codexPet.createGuideTitle }}</span>
					</div>
					<div :class="$style.guideDesc">{{ i18n.ts._codexPet.createGuideDescription }}</div>
					<div :class="$style.guideActions">
						<MkButton small primary @click="copyCodexPrompt">
							<i class="ti ti-copy"></i> {{ i18n.ts._codexPet.copyCodexPrompt }}
						</MkButton>
					</div>
				</div>

				<div
					:class="[$style.dropZone, { [$style.dropZoneActive]: dropActive }]"
					@dragover.prevent="dropActive = true"
					@dragleave="dropActive = false"
					@drop.prevent="onDropFiles"
				>
					<i class="ti ti-file-zip" :class="$style.dropIcon"></i>
					<div :class="$style.dropHint">{{ i18n.ts._codexPet.importDropHint }}</div>
					<div :class="$style.dropActions">
						<MkButton primary @click="openFilePicker">
							<i class="ti ti-folder-open"></i> {{ i18n.ts._codexPet.importSelectFiles }}
						</MkButton>
						<MkButton v-if="$i != null" @click="pickFromDrive">
							<i class="ti ti-cloud"></i> {{ i18n.ts._codexPet.importFromDrive }}
						</MkButton>
					</div>
					<input
						ref="fileInputEl"
						type="file"
						multiple
						accept=".zip,.json,.webp,.png,.gif,.avif,image/webp,image/png"
						:class="$style.hiddenInput"
						@change="onFileInputChange"
					/>
				</div>

				<MkInfo v-if="importError" warn>{{ importError }}</MkInfo>

				<div v-if="pendingImport" class="_panel" :class="$style.pendingPanel">
					<div :class="$style.pendingLayout">
						<div :class="$style.pendingPreview">
							<MkCodexPetSprite
								:src="pendingPreviewUrl"
								:spriteVersion="pendingVersion"
								rowName="waving"
								:width="116"
								:height="126"
							/>
						</div>
						<div :class="$style.pendingForm" class="_gaps_s">
							<div :class="$style.pendingNotes">
								<span>{{ i18n.tsx._codexPet.importDetectedSize({ width: pendingImport.width, height: pendingImport.height, version: pendingImport.detectedVersion === 2 ? 'v2' : 'v1' }) }}</span>
								<span v-if="pendingImport.manifestFound" :class="$style.noteBadge">{{ i18n.ts._codexPet.importManifestFound }}</span>
								<span v-if="pendingImport.versionAdjusted" :class="$style.noteBadge">{{ i18n.ts._codexPet.importVersionAdjusted }}</span>
							</div>

							<MkInput v-model="pendingName">
								<template #label>{{ i18n.ts._codexPet.importNameLabel }}</template>
							</MkInput>

							<MkInput v-model="pendingDescription">
								<template #label>{{ i18n.ts._codexPet.importDescLabel }}</template>
							</MkInput>

							<MkSelect v-model="pendingVersion" :items="versionItems">
								<template #label>{{ i18n.ts._codexPet.importFormatLabel }}</template>
							</MkSelect>

							<div :class="$style.pendingButtons">
								<MkButton primary :disabled="$i == null || savingImport" @click="commitImport">
									<i class="ti ti-cloud-upload"></i> {{ savingImport ? i18n.ts._codexPet.importSaving : i18n.ts._codexPet.importSaveAndUse }}
								</MkButton>
								<MkButton :disabled="savingImport" @click="clearPendingImport">
									{{ i18n.ts.cancel }}
								</MkButton>
							</div>
						</div>
					</div>
				</div>
			</div>
		</FormSection>
	</div>
</SearchMarker>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from 'vue';
import type * as Misskey from 'misskey-js';
import MkButton from '@/components/MkButton.vue';
import MkInfo from '@/components/MkInfo.vue';
import MkInput from '@/components/MkInput.vue';
import MkRange from '@/components/MkRange.vue';
import MkSelect from '@/components/MkSelect.vue';
import type { MkSelectItem } from '@/components/MkSelect.vue';
import MkSwitch from '@/components/MkSwitch.vue';
import FormSection from '@/components/form/section.vue';
import MkCodexPetSprite from '@/components/MkCodexPetSprite.vue';
import MkCodexPetBubble from '@/components/MkCodexPetBubble.vue';
import { $i } from '@/i.js';
import { i18n } from '@/i18n.js';
import * as os from '@/os.js';
import { definePage } from '@/page.js';
import { copyToClipboard } from '@/utility/copy-to-clipboard.js';
import { chooseDriveFile } from '@/utility/drive.js';
import { CODEX_PET_CREATION_PROMPT } from '@/utility/codex-pet/prompt.js';
import {
	CANONICAL_CELL_HEIGHT,
	CANONICAL_CELL_WIDTH,
	DIORAMA_THEMES,
} from '@/utility/codex-pet/types.js';
import type { DioramaThemeId, PetRowName, StoredCodexPet } from '@/utility/codex-pet/types.js';
import { computeLookDirectionIndex, lookDirectionToCell } from '@/utility/codex-pet/animation.js';
import {
	PetImportError,
	detectSpriteVersionFromSize,
	inspectImageBlob,
	parseCodexPetFiles,
	validateSpriteDimensions,
} from '@/utility/codex-pet/parser.js';
import { ZipParseError } from '@/utility/codex-pet/zip-reader.js';
import {
	activeCodexPet,
	allCodexPets,
	codexPetState,
	deleteCustomPet,
	importAndSaveCustomPet,
	registerDriveFileAsPet,
	updateCodexPetSettings,
} from '@/utility/codex-pet/store.js';
import {
	dismissPetSpeech,
	startCodexPetController,
	triggerPetSpeech,
} from '@/utility/codex-pet/controller.js';

const activePet = activeCodexPet;
const previewStageEl = useTemplateRef('previewStageEl');
const fileInputEl = useTemplateRef('fileInputEl');

const previewRow = ref<PetRowName>('idle');
const previewDiorama = ref<DioramaThemeId>(codexPetState.settings.widgetDefaultDiorama);
const lookTestEnabled = ref(false);
const previewPointer = ref<{ x: number; y: number } | null>(null);

const dioramaItems: MkSelectItem<DioramaThemeId>[] = [
	{ value: 'meadow', label: i18n.ts._codexPet.dioramaMeadow },
	{ value: 'cozy-room', label: i18n.ts._codexPet.dioramaCozyRoom },
	{ value: 'starry-terrace', label: i18n.ts._codexPet.dioramaStarryTerrace },
	{ value: 'sakura-veranda', label: i18n.ts._codexPet.dioramaSakuraVeranda },
	{ value: 'cafe', label: i18n.ts._codexPet.dioramaCafe },
	{ value: 'minimal', label: i18n.ts._codexPet.dioramaMinimal },
];

const versionItems: MkSelectItem<1 | 2>[] = [
	{ value: 2, label: i18n.ts._codexPet.versionV2 },
	{ value: 1, label: i18n.ts._codexPet.versionV1 },
];

const rowButtons: { row: PetRowName; label: string }[] = [
	{ row: 'idle', label: i18n.ts._codexPet.rowIdle },
	{ row: 'running-right', label: i18n.ts._codexPet.rowRunningRight },
	{ row: 'running-left', label: i18n.ts._codexPet.rowRunningLeft },
	{ row: 'waving', label: i18n.ts._codexPet.rowWaving },
	{ row: 'jumping', label: i18n.ts._codexPet.rowJumping },
	{ row: 'failed', label: i18n.ts._codexPet.rowFailed },
	{ row: 'waiting', label: i18n.ts._codexPet.rowWaiting },
	{ row: 'running', label: i18n.ts._codexPet.rowRunning },
	{ row: 'review', label: i18n.ts._codexPet.rowReview },
];

const previewSpriteWidth = computed(() => Math.round(CANONICAL_CELL_WIDTH * Math.min(1, codexPetState.settings.scale)));
const previewSpriteHeight = computed(() => Math.round(CANONICAL_CELL_HEIGHT * Math.min(1, codexPetState.settings.scale)));

const previewStageStyle = computed(() => {
	const theme = DIORAMA_THEMES.find(d => d.id === previewDiorama.value);
	return {
		backgroundImage: theme?.backgroundUrl ? `url("${theme.backgroundUrl}")` : undefined,
	};
});

const previewLookDirection = computed<number | null>(() => {
	if (!lookTestEnabled.value || activePet.value.spriteVersionNumber !== 2) return null;
	if (!previewPointer.value || !previewStageEl.value) return 0;
	const rect = previewStageEl.value.getBoundingClientRect();
	const cx = rect.left + rect.width / 2;
	const cy = rect.bottom - 20 - previewSpriteHeight.value * 0.52;
	return computeLookDirectionIndex(cx, cy, previewPointer.value.x, previewPointer.value.y);
});

const previewLookCell = computed(() => {
	return lookDirectionToCell(previewLookDirection.value ?? 0);
});

function onPreviewPointerMove(ev: PointerEvent): void {
	if (!lookTestEnabled.value) return;
	previewPointer.value = { x: ev.clientX, y: ev.clientY };
}

function onPreviewPointerLeave(): void {
	previewPointer.value = null;
}

function selectPreviewRow(row: PetRowName): void {
	lookTestEnabled.value = false;
	previewRow.value = row;
}

function toggleLookTest(): void {
	lookTestEnabled.value = !lookTestEnabled.value;
}

function triggerTestSpeech(): void {
	triggerPetSpeech({
		text: i18n.ts._codexPet.speechTestMessage,
		iconClass: 'ti ti-sparkles',
		action: 'waving',
		durationMs: 4500,
	});
}

// Settings bindings synced via i/registry
const floatingEnabled = computed({
	get: () => codexPetState.settings.floatingEnabled,
	set: (val: boolean) => { void updateCodexPetSettings({ floatingEnabled: val }); },
});

const scaleValue = ref(codexPetState.settings.scale);

function commitScale(val: number): void {
	void updateCodexPetSettings({ scale: val });
}

const wanderEnabled = computed({
	get: () => codexPetState.settings.wanderEnabled,
	set: (val: boolean) => { void updateCodexPetSettings({ wanderEnabled: val }); },
});

const lookAtCursor = computed({
	get: () => codexPetState.settings.lookAtCursor,
	set: (val: boolean) => { void updateCodexPetSettings({ lookAtCursor: val }); },
});

const reactToMisskeyEvents = computed({
	get: () => codexPetState.settings.reactToMisskeyEvents,
	set: (val: boolean) => { void updateCodexPetSettings({ reactToMisskeyEvents: val }); },
});

const speechBubbleEnabled = computed({
	get: () => codexPetState.settings.speechBubbleEnabled,
	set: (val: boolean) => { void updateCodexPetSettings({ speechBubbleEnabled: val }); },
});

const widgetDefaultDiorama = computed({
	get: () => codexPetState.settings.widgetDefaultDiorama,
	set: (val: DioramaThemeId) => { void updateCodexPetSettings({ widgetDefaultDiorama: val }); },
});

function selectActivePet(id: string): void {
	void updateCodexPetSettings({ activePetId: id });
}

async function confirmDeletePet(pet: StoredCodexPet): Promise<void> {
	if (pet.driveFileId) {
		const res = await os.form(i18n.tsx._codexPet.deletePetConfirm({ name: pet.displayName }), {
			deleteDriveFile: {
				type: 'boolean',
				label: i18n.ts._codexPet.deleteDriveFileOption,
				default: false,
			},
		});
		if (res.canceled) return;
		await deleteCustomPet(pet.id, { deleteDriveFile: res.result.deleteDriveFile });
	} else {
		const { canceled } = await os.confirm({
			type: 'warning',
			text: i18n.tsx._codexPet.deletePetConfirm({ name: pet.displayName }),
		});
		if (canceled) return;
		await deleteCustomPet(pet.id);
	}
	os.toast(i18n.ts.removed);
}

function copyCodexPrompt(): void {
	copyToClipboard(CODEX_PET_CREATION_PROMPT);
	os.toast(i18n.ts._codexPet.promptCopied);
}

// Custom Pet Import
type PendingImportState = {
	width: number;
	height: number;
	detectedVersion: 1 | 2;
	manifestFound: boolean;
	versionAdjusted: boolean;
	filename: string;
	spriteBlob: Blob | null;
	driveFile: Misskey.entities.DriveFile | null;
};

const dropActive = ref(false);
const importError = ref<string | null>(null);
const savingImport = ref(false);
const pendingImport = ref<PendingImportState | null>(null);
const pendingPreviewUrl = ref('');
const pendingName = ref('');
const pendingDescription = ref('');
const pendingVersion = ref<1 | 2>(2);

function revokePendingPreview(): void {
	if (pendingPreviewUrl.value.startsWith('blob:')) {
		URL.revokeObjectURL(pendingPreviewUrl.value);
	}
	pendingPreviewUrl.value = '';
}

function clearPendingImport(): void {
	revokePendingPreview();
	pendingImport.value = null;
	importError.value = null;
}

function mapImportErrorMessage(err: unknown): string {
	if (err instanceof ZipParseError) {
		return i18n.ts._codexPet.importErrorInvalidZip;
	}
	if (err instanceof PetImportError) {
		if (err.code === 'SPRITE_NOT_FOUND') return i18n.ts._codexPet.importErrorNoSprite;
		if (err.code === 'INVALID_DIMENSIONS' || err.code === 'IMAGE_LOAD_FAILED') {
			return i18n.ts._codexPet.importErrorInvalidDimensions;
		}
	}
	return i18n.ts._codexPet.importErrorGeneric;
}

async function handleSelectedFiles(files: File[]): Promise<void> {
	importError.value = null;
	try {
		const parsed = await parseCodexPetFiles(files);
		revokePendingPreview();
		pendingPreviewUrl.value = URL.createObjectURL(parsed.spriteBlob);
		pendingName.value = parsed.displayName;
		pendingDescription.value = parsed.description;
		pendingVersion.value = parsed.spriteVersionNumber;
		pendingImport.value = {
			width: parsed.width,
			height: parsed.height,
			detectedVersion: detectSpriteVersionFromSize(parsed.width, parsed.height),
			manifestFound: parsed.manifestFound,
			versionAdjusted: parsed.versionOverriddenByDimensions,
			filename: parsed.filename,
			spriteBlob: parsed.spriteBlob,
			driveFile: null,
		};
	} catch (err) {
		importError.value = mapImportErrorMessage(err);
	}
}

function openFilePicker(): void {
	fileInputEl.value?.click();
}

function onFileInputChange(ev: Event): void {
	const input = ev.target as HTMLInputElement;
	const files = input.files ? Array.from(input.files) : [];
	input.value = '';
	if (files.length > 0) {
		void handleSelectedFiles(files);
	}
}

function onDropFiles(ev: DragEvent): void {
	dropActive.value = false;
	const files = ev.dataTransfer?.files ? Array.from(ev.dataTransfer.files) : [];
	if (files.length > 0) {
		void handleSelectedFiles(files);
	}
}

async function pickFromDrive(): Promise<void> {
	importError.value = null;
	const files = await chooseDriveFile({ multiple: false });
	const file = files[0];
	if (!file) return;

	try {
		let width = file.properties?.width ?? 0;
		let height = file.properties?.height ?? 0;
		if (!width || !height) {
			const res = await window.fetch(file.url);
			const blob = await res.blob();
			const size = await inspectImageBlob(blob);
			width = size.width;
			height = size.height;
		}
		validateSpriteDimensions(width, height);
		const detectedVersion = detectSpriteVersionFromSize(width, height);

		revokePendingPreview();
		pendingPreviewUrl.value = file.url;
		pendingName.value = file.name.replace(/\.[^.]+$/, '') || 'Custom Pet';
		pendingDescription.value = file.comment ?? '';
		pendingVersion.value = detectedVersion;
		pendingImport.value = {
			width,
			height,
			detectedVersion,
			manifestFound: false,
			versionAdjusted: false,
			filename: file.name,
			spriteBlob: null,
			driveFile: file,
		};
	} catch (err) {
		importError.value = mapImportErrorMessage(err);
	}
}

async function commitImport(): Promise<void> {
	if (!pendingImport.value || $i == null) return;
	savingImport.value = true;
	importError.value = null;
	try {
		let saved: StoredCodexPet;
		if (pendingImport.value.driveFile) {
			saved = await registerDriveFileAsPet(pendingImport.value.driveFile, {
				displayName: pendingName.value,
				description: pendingDescription.value,
				spriteVersionNumber: pendingVersion.value,
				width: pendingImport.value.width,
				height: pendingImport.value.height,
			});
		} else if (pendingImport.value.spriteBlob) {
			saved = await importAndSaveCustomPet({
				displayName: pendingName.value,
				description: pendingDescription.value,
				spriteVersionNumber: pendingVersion.value,
				spriteBlob: pendingImport.value.spriteBlob,
				filename: pendingImport.value.filename,
				width: pendingImport.value.width,
				height: pendingImport.value.height,
			});
		} else {
			return;
		}
		await updateCodexPetSettings({ activePetId: saved.id });
		os.toast(i18n.tsx._codexPet.importSaved({ name: saved.displayName }));
		clearPendingImport();
	} catch {
		importError.value = i18n.ts._codexPet.importErrorGeneric;
	} finally {
		savingImport.value = false;
	}
}

onMounted(() => {
	startCodexPetController();
	scaleValue.value = codexPetState.settings.scale;
});

onUnmounted(() => {
	revokePendingPreview();
});

definePage(() => ({
	title: i18n.ts._codexPet.title,
	icon: 'ti ti-paw',
}));
</script>

<style lang="scss" module>
.previewStage {
	position: relative;
	display: flex;
	align-items: flex-end;
	justify-content: center;
	min-height: 220px;
	padding: 24px 16px 18px;
	border-radius: var(--MI-radius);
	background-size: cover;
	background-position: center bottom;
	overflow: hidden;
}

.previewFramed {
	border: 2px solid var(--MI_THEME-divider);
}

.previewMinimal {
	background: var(--MI_THEME-panel);
	border: 1px solid var(--MI_THEME-divider);
}

.previewBubble {
	position: absolute;
	top: 12px;
	left: 50%;
	transform: translateX(-50%);
	z-index: 2;
}

.lookBadge {
	position: absolute;
	right: 10px;
	bottom: 10px;
	padding: 3px 9px;
	border-radius: 999px;
	font-size: 0.78em;
	background: color-mix(in srgb, var(--MI_THEME-panel) 88%, transparent);
	color: var(--MI_THEME-fg);
	border: 1px solid var(--MI_THEME-divider);
}

.previewControls {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 8px;
}

.rowButtons {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.countTag {
	font-size: 0.85em;
	opacity: 0.75;
	margin-left: 6px;
}

.petGrid {
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
	gap: 10px;
}

.petCard {
	display: flex;
	gap: 12px;
	padding: 12px;
	border: 1px solid var(--MI_THEME-divider);
	align-items: center;
}

.petCardActive {
	border-color: var(--MI_THEME-accent);
	background: var(--MI_THEME-accentedBg);
}

.petThumb {
	flex: 0 0 auto;
	display: flex;
	align-items: center;
	justify-content: center;
	width: 82px;
	height: 86px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-bg);
}

.petMeta {
	flex: 1 1 auto;
	min-width: 0;
	display: flex;
	flex-direction: column;
	gap: 5px;
}

.petNameRow {
	display: flex;
	align-items: center;
	gap: 6px;
}

.petName {
	font-weight: 700;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.petBadges {
	display: flex;
	flex-wrap: wrap;
	gap: 4px;
}

.badge {
	display: inline-block;
	padding: 1px 7px;
	border-radius: 999px;
	font-size: 0.72em;
	background: var(--MI_THEME-buttonBg);
	color: var(--MI_THEME-fg);
}

.petDesc {
	font-size: 0.8em;
	opacity: 0.78;
	display: -webkit-box;
	-webkit-line-clamp: 2;
	-webkit-box-orient: vertical;
	overflow: hidden;
}

.petActions {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
	margin-top: 2px;
}

.dropZone {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 10px;
	padding: 20px 16px;
	border-radius: var(--MI-radius);
	border: 2px dashed var(--MI_THEME-inputBorder);
	background: var(--MI_THEME-panel);
	text-align: center;
	transition: border-color 150ms ease, background-color 150ms ease;
}

.dropZoneActive {
	border-color: var(--MI_THEME-accent);
	background: var(--MI_THEME-accentedBg);
}

.dropIcon {
	font-size: 2em;
	color: var(--MI_THEME-accent);
}

.dropHint {
	font-size: 0.9em;
	opacity: 0.82;
}

.dropActions {
	display: flex;
	flex-wrap: wrap;
	justify-content: center;
	gap: 8px;
}

.hiddenInput {
	display: none;
}

.guideBox {
	display: flex;
	flex-direction: column;
	gap: 8px;
	padding: 12px 14px;
	border: 1px solid var(--MI_THEME-divider);
}

.guideHeader {
	display: flex;
	align-items: center;
	gap: 6px;
	font-weight: 700;
}

.guideIcon {
	color: var(--MI_THEME-accent);
}

.guideTitle {
	font-size: 0.95em;
}

.guideDesc {
	font-size: 0.86em;
	opacity: 0.86;
	line-height: 1.5;
}

.guideActions {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.pendingPanel {
	padding: 14px;
	border: 1px solid var(--MI_THEME-accent);
}

.pendingLayout {
	display: flex;
	flex-wrap: wrap;
	gap: 16px;
	align-items: flex-start;
}

.pendingPreview {
	flex: 0 0 auto;
	display: flex;
	align-items: center;
	justify-content: center;
	padding: 10px;
	border-radius: var(--MI-radius);
	background: var(--MI_THEME-bg);
}

.pendingForm {
	flex: 1 1 240px;
	min-width: 0;
}

.pendingNotes {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
	font-size: 0.84em;
	opacity: 0.86;
}

.noteBadge {
	padding: 1px 8px;
	border-radius: 999px;
	background: var(--MI_THEME-accentedBg);
	color: var(--MI_THEME-accent);
	font-size: 0.88em;
}

.pendingButtons {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}
</style>
