/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { CANVAS_SIZE } from './animations.js';
import { createPartInstance, renderPart } from './parts-catalog.js';
import type { DrawLayer, PartInstance } from './types.js';

export interface DrawTemplate {
	id: string;
	name: string;
	description: string;
	pixelModeDefault: boolean;
	createLayers: () => DrawLayer[];
}

function rasterizePartsToDataUrl(parts: PartInstance[]): string | null {
	if (typeof window === 'undefined' || typeof window.document === 'undefined') return null;
	const c = window.document.createElement('canvas');
	c.width = CANVAS_SIZE;
	c.height = CANVAS_SIZE;
	const ctx = c.getContext('2d');
	if (!ctx) return null;
	for (const part of parts) {
		renderPart(ctx, part);
	}
	return c.toDataURL('image/png');
}

function makeRasterLayer(name: string, parts: PartInstance[] = []): DrawLayer {
	return {
		id: `layer_${Math.random().toString(36).slice(2, 10)}`,
		name,
		kind: 'raster',
		visible: true,
		locked: false,
		opacity: 1,
		blendMode: 'source-over',
		x: 0,
		y: 0,
		scaleX: 1,
		scaleY: 1,
		rotation: 0,
		imageDataUrl: parts.length > 0 ? rasterizePartsToDataUrl(parts) : null,
	};
}

export const DRAW_TEMPLATES: ReadonlyArray<DrawTemplate> = [
	{
		id: 'nyanpuppu_base',
		name: 'にゃんぷっぷー風ベース',
		description: '顔・ほっぺ・目・口・装飾が別レイヤーに分かれたテンプレート。ベースを保存して表情差分を量産できます。',
		pixelModeDefault: false,
		createLayers: () => [
			makeRasterLayer('ベース (顔・耳)', [createPartInstance('nyanpuppu_face')]),
			makeRasterLayer('ほっぺ', [createPartInstance('fx_blush')]),
			makeRasterLayer('目 (差替用)', [createPartInstance('eyes_round')]),
			makeRasterLayer('口 (差替用)', [createPartInstance('mouth_cat')]),
			makeRasterLayer('装飾 (描き足し用)'),
		],
	},
	{
		id: 'round_face_base',
		name: '丸顔絵文字ベース',
		description: '丸顔・目・口・装飾の4レイヤー構成。',
		pixelModeDefault: false,
		createLayers: () => [
			makeRasterLayer('ベース丸顔', [createPartInstance('round_face')]),
			makeRasterLayer('目 (差替用)', [createPartInstance('eyes_happy')]),
			makeRasterLayer('口 (差替用)', [createPartInstance('mouth_smile', { y: 148 })]),
			makeRasterLayer('装飾'),
		],
	},
	{
		id: 'speech_bubble_stamp',
		name: '吹き出しスタンプベース',
		description: '編集可能な吹き出しシェイプと文字レイヤーのセット。',
		pixelModeDefault: false,
		createLayers: () => [
			{
				id: `layer_${Math.random().toString(36).slice(2, 10)}`,
				name: '吹き出し',
				kind: 'shape',
				shapeType: 'bubble',
				visible: true,
				locked: false,
				opacity: 1,
				blendMode: 'source-over',
				x: 128,
				y: 124,
				scaleX: 1,
				scaleY: 1,
				rotation: 0,
				width: 196,
				height: 144,
				fillColor: '#ffffff',
				fillEnabled: true,
				strokeColor: '#334155',
				strokeWidth: 8,
			},
			{
				id: `layer_${Math.random().toString(36).slice(2, 10)}`,
				name: '文字',
				kind: 'text',
				visible: true,
				locked: false,
				opacity: 1,
				blendMode: 'source-over',
				x: 128,
				y: 118,
				scaleX: 1,
				scaleY: 1,
				rotation: 0,
				text: 'それな',
				fontFamily: 'sans-serif',
				fontSize: 48,
				fontWeight: '900',
				color: '#1e293b',
				strokeColor: '#ffffff',
				strokeWidth: 4,
			},
		],
	},
	{
		id: 'pixel_art',
		name: 'ドット絵 (32x32グリッド)',
		description: 'くっきりしたドット絵向けのピクセル描画設定で開始します。',
		pixelModeDefault: true,
		createLayers: () => [makeRasterLayer('ドットレイヤー')],
	},
	{
		id: 'blank',
		name: '白紙キャンバス',
		description: '透明キャンバスから自由に描きます。',
		pixelModeDefault: false,
		createLayers: () => [makeRasterLayer('レイヤー 1')],
	},
];
