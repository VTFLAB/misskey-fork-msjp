<!--
SPDX-FileCopyrightText: syuilo and misskey-project
SPDX-License-Identifier: AGPL-3.0-only
-->

<template>
<PageWithHeader v-model:tab="pageTab" :tabs="pageTabs" :swipable="false">
	<div v-if="pageTab === 'create'" class="_spacer" style="--MI_SPACER-w: 1180px;">
		<div class="_gaps_s">
			<MkInfo>{{ i18n.ts._emojiMaker.localNotice }}</MkInfo>

			<div class="_panel" :class="$style.projectBar">
				<MkInput v-model="projectName" :placeholder="i18n.ts._emojiMaker.projectNamePlaceholder" :class="$style.projectNameInput">
					<template #prefix><i class="ti ti-tag"></i></template>
				</MkInput>
				<div :class="$style.projectActions">
					<MkButton small primary @click="saveLocalProject(false)">
						<i class="ti ti-device-floppy"></i> {{ i18n.ts._emojiMaker.projectSave }}
					</MkButton>
					<MkButton small @click="saveLocalProject(true)">
						<i class="ti ti-copy"></i> {{ i18n.ts._emojiMaker.projectSaveAsNew }}
					</MkButton>
					<MkButton small @click="openProjectsModal">
						<i class="ti ti-folders"></i> {{ i18n.ts._emojiMaker.projectLoadOpen }}
					</MkButton>
				</div>
			</div>

			<div :class="$style.workspace">
				<div :class="$style.leftPane">
					<div class="_panel" :class="$style.modePanel">
						<div :class="$style.modeTabs">
							<MkButton
								v-for="m in modeItems"
								:key="m.id"
								small
								:primary="mode === m.id"
								@click="switchMode(m.id)"
							>
								<i :class="m.icon"></i> {{ m.label }}
							</MkButton>
						</div>

						<div :class="$style.modeBody">
							<EmojiMakerTextPanel v-if="mode === 'text'" v-model="textConfig"/>
							<EmojiMakerImagePanel v-else-if="mode === 'image'" v-model="imageConfig" :loadedImage="loadedImage"/>
							<EmojiMakerPartsPanel v-else-if="mode === 'parts'" v-model="parts" @convertToDraw="convertPartsToDraw"/>
							<EmojiMakerDrawCanvas
								v-else
								ref="drawCanvasRef"
								v-model="drawLayers"
								@rendered="onDrawRendered"
							/>
						</div>
					</div>
				</div>

				<div :class="$style.rightPane">
					<EmojiMakerPreviewBar
						ref="previewBarRef"
						:baseCanvas="baseCanvas"
						:animation="animation"
						:effects="effects"
					/>

					<div class="_panel" :class="$style.effectsPanel">
						<EmojiMakerEffectsPanel
							v-model:animation="animation"
							v-model:effects="effects"
							v-model:exportFormat="exportFormat"
							v-model:exportSize="exportSize"
						/>
					</div>

					<div class="_panel" :class="$style.exportPanel">
						<MkButton rounded :disabled="exporting" @click="downloadCurrent">
							<i class="ti ti-download"></i> {{ i18n.ts._emojiMaker.downloadImage }}
						</MkButton>
						<MkButton primary rounded :disabled="exporting" @click="openSubmitModal">
							<i class="ti ti-send"></i> {{ i18n.ts._emojiMaker.submitRequest }}
						</MkButton>
					</div>
				</div>
			</div>
		</div>
	</div>

	<EmojiMakerMyRequests v-else ref="myRequestsRef"/>
</PageWithHeader>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, useTemplateRef, watch } from 'vue';
import MkButton from '@/components/MkButton.vue';
import MkInput from '@/components/MkInput.vue';
import MkInfo from '@/components/MkInfo.vue';
import * as os from '@/os.js';
import { i18n } from '@/i18n.js';
import { definePage } from '@/page.js';
import { useRouter } from '@/router.js';
import { CANVAS_SIZE, exportEmojiBlob, isAnimatedSetup, renderAnimatedFrame } from '@/utility/emoji-maker/animations.js';
import { renderTextEmoji } from '@/utility/emoji-maker/text-renderer.js';
import { renderImageEmoji } from '@/utility/emoji-maker/image-processor.js';
import { PARTS_PRESETS, partsToDrawLayers, renderPartsEmoji } from '@/utility/emoji-maker/parts-catalog.js';
import { DRAW_TEMPLATES } from '@/utility/emoji-maker/templates.js';
import { saveProject } from '@/utility/emoji-maker/project-store.js';
import {
	createDefaultAnimation,
	createDefaultEffects,
	createDefaultImageConfig,
	createDefaultTextConfig,
} from '@/utility/emoji-maker/types.js';
import type {
	DrawLayer,
	EmojiMakerMode,
	ExportFormat,
	ExportSize,
	PartInstance,
	SavedEmojiProject,
} from '@/utility/emoji-maker/types.js';
import EmojiMakerTextPanel from './emoji-maker/EmojiMakerTextPanel.vue';
import EmojiMakerImagePanel from './emoji-maker/EmojiMakerImagePanel.vue';
import EmojiMakerPartsPanel from './emoji-maker/EmojiMakerPartsPanel.vue';
import EmojiMakerDrawCanvas from './emoji-maker/EmojiMakerDrawCanvas.vue';
import EmojiMakerEffectsPanel from './emoji-maker/EmojiMakerEffectsPanel.vue';
import EmojiMakerPreviewBar from './emoji-maker/EmojiMakerPreviewBar.vue';
import EmojiMakerMyRequests from './emoji-maker/EmojiMakerMyRequests.vue';

const router = useRouter();
const initialTab = router.currentRoute.value.query?.tab === 'requests' ? 'requests' : 'create';
const pageTab = ref<'create' | 'requests'>(initialTab);

const pageTabs = computed(() => [
	{ key: 'create', title: i18n.ts._emojiMaker.tabCreate, icon: 'ti ti-mood-edit' },
	{ key: 'requests', title: i18n.ts._emojiMaker.tabRequests, icon: 'ti ti-history' },
]);

const modeItems = computed(() => [
	{ id: 'text' as EmojiMakerMode, label: i18n.ts._emojiMaker.modeText, icon: 'ti ti-typography' },
	{ id: 'image' as EmojiMakerMode, label: i18n.ts._emojiMaker.modeImage, icon: 'ti ti-photo' },
	{ id: 'parts' as EmojiMakerMode, label: i18n.ts._emojiMaker.modeParts, icon: 'ti ti-puzzle' },
	{ id: 'draw' as EmojiMakerMode, label: i18n.ts._emojiMaker.modeDraw, icon: 'ti ti-brush' },
]);

const mode = ref<EmojiMakerMode>('text');
const projectId = ref<string>(`proj_${Date.now().toString(36)}`);
const projectName = ref<string>('');

const textConfig = reactive(createDefaultTextConfig());
const imageConfig = reactive(createDefaultImageConfig());
const loadedImage = ref<HTMLImageElement | null>(null);
const parts = ref<PartInstance[]>(
	PARTS_PRESETS[0].parts.map(p => ({ ...p, id: `p_${Math.random().toString(36).slice(2, 10)}` })),
);
const drawLayers = ref<DrawLayer[]>(DRAW_TEMPLATES[0].createLayers());

const animation = reactive(createDefaultAnimation());
const effects = reactive(createDefaultEffects());
const exportFormat = ref<ExportFormat>('png');
const exportSize = ref<ExportSize>(128);
const exporting = ref(false);

const baseCanvas = window.document.createElement('canvas');
baseCanvas.width = CANVAS_SIZE;
baseCanvas.height = CANVAS_SIZE;

const drawCanvasRef = useTemplateRef('drawCanvasRef');
const previewBarRef = useTemplateRef('previewBarRef');
const myRequestsRef = useTemplateRef('myRequestsRef');

function renderBaseFromState() {
	if (mode.value === 'text') {
		renderTextEmoji(baseCanvas, textConfig);
	} else if (mode.value === 'image') {
		renderImageEmoji(baseCanvas, loadedImage.value, imageConfig);
	} else if (mode.value === 'parts') {
		renderPartsEmoji(baseCanvas, parts.value);
	} else if (mode.value === 'draw') {
		drawCanvasRef.value?.recompose();
	}
	previewBarRef.value?.refresh();
}

function onDrawRendered(composed: HTMLCanvasElement) {
	if (mode.value !== 'draw') return;
	const ctx = baseCanvas.getContext('2d');
	if (!ctx) return;
	ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
	ctx.drawImage(composed, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
	previewBarRef.value?.refresh();
}

function switchMode(nextMode: EmojiMakerMode) {
	mode.value = nextMode;
	renderBaseFromState();
}

function convertPartsToDraw() {
	const converted = partsToDrawLayers(parts.value);
	mode.value = 'draw';
	drawLayers.value = converted;
	drawCanvasRef.value?.loadExternalLayers(converted);
}

watch(
	() => imageConfig.dataUrl,
	(url) => {
		if (!url) {
			loadedImage.value = null;
			renderBaseFromState();
			return;
		}
		const img = new Image();
		img.onload = () => {
			loadedImage.value = img;
			renderBaseFromState();
		};
		img.src = url;
	},
);

watch(
	[textConfig, imageConfig, parts, mode],
	() => {
		renderBaseFromState();
	},
	{ deep: true },
);

watch(
	() => [animation.type, effects.speedlinesEnabled, effects.sparkleEnabled, effects.glitchEnabled],
	() => {
		const anim = isAnimatedSetup(animation, effects);
		if (anim && (exportFormat.value === 'png' || exportFormat.value === 'webp')) {
			exportFormat.value = 'apng';
		} else if (!anim && (exportFormat.value === 'apng' || exportFormat.value === 'gif')) {
			exportFormat.value = 'png';
		}
	},
);

function buildThumbnailDataUrl(): string {
	const thumb = window.document.createElement('canvas');
	thumb.width = 96;
	thumb.height = 96;
	renderAnimatedFrame(baseCanvas, thumb, 0, animation, effects);
	return thumb.toDataURL('image/png');
}

async function saveLocalProject(asNew: boolean) {
	if (asNew) {
		projectId.value = `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
	}
	const currentLayers = mode.value === 'draw' && drawCanvasRef.value
		? drawCanvasRef.value.exportCurrentLayers()
		: drawLayers.value;

	const title = projectName.value.trim()
		|| (mode.value === 'text' ? textConfig.text.replace(/\s+/g, '') : '')
		|| `emoji_${new Date().toLocaleTimeString('ja-JP', { hour12: false }).replace(/:/g, '')}`;

	const project: SavedEmojiProject = {
		id: projectId.value,
		name: asNew && projectName.value.trim() ? `${projectName.value.trim()} (複製)` : title,
		updatedAt: Date.now(),
		mode: mode.value,
		thumbnailDataUrl: buildThumbnailDataUrl(),
		textConfig: { ...textConfig },
		imageConfig: { ...imageConfig },
		parts: parts.value.map(p => ({ ...p })),
		layers: currentLayers,
		animation: { ...animation },
		effects: { ...effects },
		exportSize: exportSize.value,
		exportFormat: exportFormat.value,
	};

	const saved = await saveProject(project);
	projectName.value = saved.name;
	await os.alert({
		type: 'success',
		text: asNew ? i18n.ts._emojiMaker.projectDuplicatedToast : i18n.ts._emojiMaker.projectSavedToast,
	});
}

async function loadProject(proj: SavedEmojiProject) {
	projectId.value = proj.id;
	projectName.value = proj.name;
	mode.value = proj.mode;
	if (proj.textConfig) Object.assign(textConfig, proj.textConfig);
	if (proj.imageConfig) Object.assign(imageConfig, proj.imageConfig);
	if (proj.parts) parts.value = proj.parts.map(p => ({ ...p }));
	if (proj.layers) {
		drawLayers.value = proj.layers;
		await drawCanvasRef.value?.loadExternalLayers(proj.layers);
	}
	Object.assign(animation, proj.animation);
	Object.assign(effects, proj.effects);
	exportSize.value = proj.exportSize;
	if (proj.exportFormat) exportFormat.value = proj.exportFormat;
	renderBaseFromState();
}

async function openProjectsModal() {
	const { dispose } = await os.popupAsyncWithDialog(
		import('./emoji-maker/EmojiMakerProjectsModal.vue').then(x => x.default),
		{},
		{
			load: (proj: SavedEmojiProject) => {
				loadProject(proj);
			},
			closed: () => dispose(),
		},
	);
}

async function buildExport() {
	if (mode.value === 'draw') {
		drawCanvasRef.value?.recompose();
	}
	return await exportEmojiBlob(baseCanvas, animation, effects, {
		format: exportFormat.value,
		size: exportSize.value,
	});
}

async function downloadCurrent() {
	if (exporting.value) return;
	exporting.value = true;
	try {
		const { blob, ext } = await buildExport();
		const stem = (projectName.value.trim() || 'emoji').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'emoji';
		const url = URL.createObjectURL(blob);
		const a = window.document.createElement('a');
		a.href = url;
		a.download = `${stem}.${ext}`;
		a.click();
		window.setTimeout(() => URL.revokeObjectURL(url), 1000);
	} finally {
		exporting.value = false;
	}
}

async function openSubmitModal() {
	if (exporting.value) return;
	exporting.value = true;
	try {
		const { blob, mime, ext } = await buildExport();
		const { dispose } = await os.popupAsyncWithDialog(
			import('./emoji-maker/EmojiMakerSubmitModal.vue').then(x => x.default),
			{
				blob,
				mime,
				ext,
				initialName: projectName.value,
			},
			{
				submitted: () => {
					pageTab.value = 'requests';
					myRequestsRef.value?.reload();
				},
				closed: () => dispose(),
			},
		);
	} finally {
		exporting.value = false;
	}
}

onMounted(() => {
	renderBaseFromState();
});

definePage(computed(() => ({
	title: i18n.ts._emojiMaker.title,
	subtitle: i18n.ts._emojiMaker.subtitle,
	icon: 'ti ti-mood-edit',
	needWideArea: true,
})));
</script>

<style lang="scss" module>
.projectBar {
	padding: 10px 14px;
	display: flex;
	align-items: center;
	gap: 10px;
	flex-wrap: wrap;
}

.projectNameInput {
	flex: 1;
	min-width: 220px;
}

.projectActions {
	display: flex;
	flex-wrap: wrap;
	gap: 8px;
}

.workspace {
	display: grid;
	grid-template-columns: minmax(0, 1.35fr) minmax(300px, 1fr);
	gap: 14px;
	align-items: start;
}

@media (max-width: 920px) {
	.workspace {
		grid-template-columns: minmax(0, 1fr);
	}
}

.leftPane,
.rightPane {
	display: flex;
	flex-direction: column;
	gap: 14px;
	min-width: 0;
}

.modePanel {
	padding: 14px;
	display: flex;
	flex-direction: column;
	gap: 14px;
}

.modeTabs {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.modeBody {
	min-width: 0;
}

.effectsPanel {
	padding: 14px;
}

.exportPanel {
	padding: 14px;
	display: flex;
	flex-wrap: wrap;
	gap: 10px;
	justify-content: flex-end;
}
</style>
