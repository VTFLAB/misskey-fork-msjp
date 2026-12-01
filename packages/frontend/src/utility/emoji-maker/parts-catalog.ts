/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { CANVAS_SIZE } from './animations.js';
import type { DrawLayer, PartCategory, PartInstance } from './types.js';

export interface PartDefinition {
	id: string;
	category: PartCategory;
	label: string;
	defaultColor: string;
	defaultSecondaryColor: string;
	defaultStrokeColor: string;
	defaultX: number;
	defaultY: number;
	render: (ctx: CanvasRenderingContext2D, part: PartInstance) => void;
}

export interface PartsPreset {
	id: string;
	label: string;
	parts: PartInstance[];
}

function makePartInstance(def: PartDefinition, overrides: Partial<PartInstance> = {}): PartInstance {
	return {
		id: `p_${Math.random().toString(36).slice(2, 10)}`,
		partId: def.id,
		category: def.category,
		x: def.defaultX,
		y: def.defaultY,
		scaleX: 1,
		scaleY: 1,
		rotation: 0,
		flipX: false,
		color: def.defaultColor,
		secondaryColor: def.defaultSecondaryColor,
		strokeColor: def.defaultStrokeColor,
		text: def.category === 'text' ? 'にゃん' : undefined,
		visible: true,
		...overrides,
	};
}

function drawStarPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number, points = 5): void {
	ctx.beginPath();
	for (let i = 0; i < points * 2; i++) {
		const r = i % 2 === 0 ? outerR : innerR;
		const a = (i * Math.PI) / points - Math.PI / 2;
		const px = cx + Math.cos(a) * r;
		const py = cy + Math.sin(a) * r;
		if (i === 0) ctx.moveTo(px, py);
		else ctx.lineTo(px, py);
	}
	ctx.closePath();
}

function drawHeartPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number): void {
	const s = size;
	ctx.beginPath();
	ctx.moveTo(cx, cy + s * 0.65);
	ctx.bezierCurveTo(cx - s * 1.15, cy + s * 0.05, cx - s * 0.95, cy - s * 0.85, cx, cy - s * 0.25);
	ctx.bezierCurveTo(cx + s * 0.95, cy - s * 0.85, cx + s * 1.15, cy + s * 0.05, cx, cy + s * 0.65);
	ctx.closePath();
}

function drawNyanpuppuBase(ctx: CanvasRenderingContext2D, fill: string, innerEar: string, stroke: string): void {
	ctx.save();
	ctx.lineWidth = 10;
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	ctx.strokeStyle = stroke;
	ctx.fillStyle = fill;

	// Round cute cat silhouette with pointy ears
	ctx.beginPath();
	ctx.moveTo(-76, -24);
	ctx.quadraticCurveTo(-84, -76, -64, -84);
	ctx.quadraticCurveTo(-46, -90, -24, -64);
	ctx.quadraticCurveTo(0, -70, 24, -64);
	ctx.quadraticCurveTo(46, -90, 64, -84);
	ctx.quadraticCurveTo(84, -76, 76, -24);
	ctx.bezierCurveTo(96, 8, 92, 74, 0, 78);
	ctx.bezierCurveTo(-92, 74, -96, 8, -76, -24);
	ctx.closePath();
	ctx.fill();
	ctx.stroke();

	// Inner ears
	ctx.fillStyle = innerEar;
	ctx.beginPath();
	ctx.moveTo(-64, -36);
	ctx.quadraticCurveTo(-66, -66, -54, -70);
	ctx.quadraticCurveTo(-42, -66, -34, -48);
	ctx.closePath();
	ctx.fill();

	ctx.beginPath();
	ctx.moveTo(64, -36);
	ctx.quadraticCurveTo(66, -66, 54, -70);
	ctx.quadraticCurveTo(42, -66, 34, -48);
	ctx.closePath();
	ctx.fill();

	// Soft top highlight
	ctx.fillStyle = 'rgba(255,255,255,0.35)';
	ctx.beginPath();
	ctx.ellipse(-26, -36, 20, 9, -0.3, 0, Math.PI * 2);
	ctx.fill();
	ctx.restore();
}

export const PART_DEFINITIONS: ReadonlyArray<PartDefinition> = [
	// Bases
	{
		id: 'nyanpuppu_face',
		category: 'base',
		label: 'にゃんぷっぷー風',
		defaultColor: '#ffe066',
		defaultSecondaryColor: '#ffb3c1',
		defaultStrokeColor: '#5c4028',
		defaultX: 128,
		defaultY: 136,
		render: (ctx, p) => drawNyanpuppuBase(ctx, p.color, p.secondaryColor, p.strokeColor),
	},
	{
		id: 'round_face',
		category: 'base',
		label: '丸顔ベース',
		defaultColor: '#ffd93d',
		defaultSecondaryColor: '#fff2a6',
		defaultStrokeColor: '#5c4028',
		defaultX: 128,
		defaultY: 128,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 10;
			ctx.beginPath();
			ctx.arc(0, 0, 84, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			ctx.fillStyle = p.secondaryColor;
			ctx.globalAlpha = 0.45;
			ctx.beginPath();
			ctx.ellipse(-26, -42, 24, 10, -0.4, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
		},
	},
	{
		id: 'mochi_face',
		category: 'base',
		label: 'もちもちベース',
		defaultColor: '#fff7ed',
		defaultSecondaryColor: '#fed7aa',
		defaultStrokeColor: '#5c4028',
		defaultX: 128,
		defaultY: 136,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 10;
			ctx.beginPath();
			ctx.moveTo(0, -72);
			ctx.bezierCurveTo(68, -72, 92, -16, 88, 34);
			ctx.bezierCurveTo(84, 76, 42, 80, 0, 80);
			ctx.bezierCurveTo(-42, 80, -84, 76, -88, 34);
			ctx.bezierCurveTo(-92, -16, -68, -72, 0, -72);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'bunny_round',
		category: 'base',
		label: 'うさぎベース',
		defaultColor: '#fff1f2',
		defaultSecondaryColor: '#fecdd3',
		defaultStrokeColor: '#5c4028',
		defaultX: 128,
		defaultY: 148,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 9;
			// Ears
			for (const dir of [-1, 1]) {
				ctx.beginPath();
				ctx.ellipse(dir * 32, -82, 16, 44, dir * 0.14, 0, Math.PI * 2);
				ctx.fill();
				ctx.stroke();
				ctx.fillStyle = p.secondaryColor;
				ctx.beginPath();
				ctx.ellipse(dir * 32, -82, 8, 28, dir * 0.14, 0, Math.PI * 2);
				ctx.fill();
				ctx.fillStyle = p.color;
			}
			// Head
			ctx.beginPath();
			ctx.ellipse(0, 0, 76, 66, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'speech_round',
		category: 'base',
		label: 'まる吹き出し',
		defaultColor: '#ffffff',
		defaultSecondaryColor: '#e2e8f0',
		defaultStrokeColor: '#334155',
		defaultX: 128,
		defaultY: 122,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 9;
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.roundRect(-88, -68, 176, 126, 44);
			ctx.moveTo(-26, 56);
			ctx.lineTo(-48, 92);
			ctx.lineTo(4, 58);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'speech_spiky',
		category: 'base',
		label: 'ギザギザ吹き出し',
		defaultColor: '#fef08a',
		defaultSecondaryColor: '#facc15',
		defaultStrokeColor: '#dc2626',
		defaultX: 128,
		defaultY: 128,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 8;
			ctx.lineJoin = 'round';
			drawStarPath(ctx, 0, 0, 102, 72, 12);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'star_base',
		category: 'base',
		label: '星プレート',
		defaultColor: '#fde047',
		defaultSecondaryColor: '#f59e0b',
		defaultStrokeColor: '#854d0e',
		defaultX: 128,
		defaultY: 132,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 9;
			ctx.lineJoin = 'round';
			drawStarPath(ctx, 0, 0, 96, 46, 5);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'heart_base',
		category: 'base',
		label: 'ハートプレート',
		defaultColor: '#fb7185',
		defaultSecondaryColor: '#fecdd3',
		defaultStrokeColor: '#881337',
		defaultX: 128,
		defaultY: 132,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 9;
			ctx.lineJoin = 'round';
			drawHeartPath(ctx, 0, 0, 96);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'badge_rounded',
		category: 'base',
		label: '角丸バッジ',
		defaultColor: '#86b300',
		defaultSecondaryColor: '#bef264',
		defaultStrokeColor: '#365314',
		defaultX: 128,
		defaultY: 128,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 8;
			ctx.beginPath();
			ctx.roundRect(-92, -72, 184, 144, 34);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},

	// Eyes
	{
		id: 'eyes_round',
		category: 'eyes',
		label: 'くりくり目',
		defaultColor: '#2d1e12',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#2d1e12',
		defaultX: 128,
		defaultY: 122,
		render: (ctx, p) => {
			ctx.save();
			for (const dir of [-1, 1]) {
				ctx.fillStyle = p.color;
				ctx.beginPath();
				ctx.ellipse(dir * 34, 0, 12, 15, 0, 0, Math.PI * 2);
				ctx.fill();
				ctx.fillStyle = p.secondaryColor;
				ctx.beginPath();
				ctx.arc(dir * 34 - 4, -5, 4.5, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'eyes_happy',
		category: 'eyes',
		label: 'にっこり目',
		defaultColor: '#3a2414',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 122,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 9;
			ctx.lineCap = 'round';
			for (const dir of [-1, 1]) {
				ctx.beginPath();
				ctx.arc(dir * 34, 6, 15, Math.PI * 1.12, Math.PI * 1.88);
				ctx.stroke();
			}
			ctx.restore();
		},
	},
	{
		id: 'eyes_jitome',
		category: 'eyes',
		label: 'ジト目',
		defaultColor: '#2d1e12',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#2d1e12',
		defaultX: 128,
		defaultY: 122,
		render: (ctx, p) => {
			ctx.save();
			for (const dir of [-1, 1]) {
				ctx.fillStyle = p.secondaryColor;
				ctx.strokeStyle = p.color;
				ctx.lineWidth = 6;
				ctx.beginPath();
				ctx.rect(dir * 34 - 16, -6, 32, 16);
				ctx.fill();
				ctx.beginPath();
				ctx.moveTo(dir * 34 - 18, -6);
				ctx.lineTo(dir * 34 + 18, -6);
				ctx.stroke();
				ctx.fillStyle = p.color;
				ctx.beginPath();
				ctx.arc(dir * 34, 2, 7, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'eyes_sparkle',
		category: 'eyes',
		label: 'キラキラ目',
		defaultColor: '#2d1e12',
		defaultSecondaryColor: '#fde047',
		defaultStrokeColor: '#ffffff',
		defaultX: 128,
		defaultY: 122,
		render: (ctx, p) => {
			ctx.save();
			for (const dir of [-1, 1]) {
				ctx.fillStyle = p.color;
				ctx.beginPath();
				ctx.arc(dir * 34, 0, 17, 0, Math.PI * 2);
				ctx.fill();
				ctx.fillStyle = p.strokeColor;
				ctx.beginPath();
				ctx.arc(dir * 34 - 5, -6, 6, 0, Math.PI * 2);
				ctx.arc(dir * 34 + 6, 6, 3, 0, Math.PI * 2);
				ctx.fill();
				ctx.fillStyle = p.secondaryColor;
				drawStarPath(ctx, dir * 34 + 6, -5, 6, 2.5, 4);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'eyes_surprised',
		category: 'eyes',
		label: 'びっくり目',
		defaultColor: '#2d1e12',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#2d1e12',
		defaultX: 128,
		defaultY: 120,
		render: (ctx, p) => {
			ctx.save();
			for (const dir of [-1, 1]) {
				ctx.fillStyle = p.secondaryColor;
				ctx.strokeStyle = p.color;
				ctx.lineWidth = 6;
				ctx.beginPath();
				ctx.arc(dir * 34, 0, 18, 0, Math.PI * 2);
				ctx.fill();
				ctx.stroke();
				ctx.fillStyle = p.color;
				ctx.beginPath();
				ctx.arc(dir * 34, 0, 5, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'eyes_teary',
		category: 'eyes',
		label: 'うるうる目',
		defaultColor: '#2d1e12',
		defaultSecondaryColor: '#7dd3fc',
		defaultStrokeColor: '#ffffff',
		defaultX: 128,
		defaultY: 122,
		render: (ctx, p) => {
			ctx.save();
			for (const dir of [-1, 1]) {
				ctx.fillStyle = p.color;
				ctx.beginPath();
				ctx.ellipse(dir * 34, 0, 14, 16, 0, 0, Math.PI * 2);
				ctx.fill();
				ctx.fillStyle = p.secondaryColor;
				ctx.beginPath();
				ctx.ellipse(dir * 34, 11, 12, 6, 0, 0, Math.PI * 2);
				ctx.fill();
				ctx.fillStyle = p.strokeColor;
				ctx.beginPath();
				ctx.arc(dir * 34 - 5, -5, 5, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'eyes_x',
		category: 'eyes',
		label: 'ばってん目',
		defaultColor: '#3a2414',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 122,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 8;
			ctx.lineCap = 'round';
			for (const dir of [-1, 1]) {
				const cx = dir * 34;
				ctx.beginPath();
				ctx.moveTo(cx - 12, -10);
				ctx.lineTo(cx + 12, 10);
				ctx.moveTo(cx + 12, -10);
				ctx.lineTo(cx - 12, 10);
				ctx.stroke();
			}
			ctx.restore();
		},
	},
	{
		id: 'eyes_heart',
		category: 'eyes',
		label: 'ハート目',
		defaultColor: '#f43f5e',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#881337',
		defaultX: 128,
		defaultY: 122,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			for (const dir of [-1, 1]) {
				drawHeartPath(ctx, dir * 34, 2, 19);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'eyes_wink',
		category: 'eyes',
		label: 'ウインク',
		defaultColor: '#2d1e12',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#2d1e12',
		defaultX: 128,
		defaultY: 122,
		render: (ctx, p) => {
			ctx.save();
			// Left open
			ctx.fillStyle = p.color;
			ctx.beginPath();
			ctx.ellipse(-34, 0, 12, 15, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.fillStyle = p.secondaryColor;
			ctx.beginPath();
			ctx.arc(-38, -5, 4.5, 0, Math.PI * 2);
			ctx.fill();
			// Right wink
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 8;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(20, -6);
			ctx.lineTo(44, 0);
			ctx.lineTo(20, 8);
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'eyes_sleepy',
		category: 'eyes',
		label: 'ねむい目',
		defaultColor: '#3a2414',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 124,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 7;
			ctx.lineCap = 'round';
			for (const dir of [-1, 1]) {
				ctx.beginPath();
				ctx.arc(dir * 34, -2, 14, 0.2, Math.PI - 0.2);
				ctx.stroke();
			}
			ctx.restore();
		},
	},

	// Mouths
	{
		id: 'mouth_cat',
		category: 'mouth',
		label: '猫口 (ω)',
		defaultColor: '#3a2414',
		defaultSecondaryColor: '#fb7185',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 152,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 7;
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo(-22, -2);
			ctx.quadraticCurveTo(-11, 13, 0, -1);
			ctx.quadraticCurveTo(11, 13, 22, -2);
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'mouth_smile',
		category: 'mouth',
		label: 'スマイル',
		defaultColor: '#3a2414',
		defaultSecondaryColor: '#fb7185',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 154,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 7;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.arc(0, -6, 22, 0.25, Math.PI - 0.25);
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'mouth_big_laugh',
		category: 'mouth',
		label: '大笑い',
		defaultColor: '#7f1d1d',
		defaultSecondaryColor: '#fb7185',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 156,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 6;
			ctx.beginPath();
			ctx.moveTo(-28, -8);
			ctx.lineTo(28, -8);
			ctx.quadraticCurveTo(26, 26, 0, 26);
			ctx.quadraticCurveTo(-26, 26, -28, -8);
			ctx.closePath();
			ctx.fill();
			ctx.fillStyle = p.secondaryColor;
			ctx.beginPath();
			ctx.ellipse(0, 18, 14, 7, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'mouth_o',
		category: 'mouth',
		label: 'ほえー口',
		defaultColor: '#fb7185',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 158,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 6;
			ctx.beginPath();
			ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'mouth_blep',
		category: 'mouth',
		label: 'てへぺろ',
		defaultColor: '#3a2414',
		defaultSecondaryColor: '#fb7185',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 154,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.secondaryColor;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 5.5;
			ctx.beginPath();
			ctx.moveTo(-12, 2);
			ctx.quadraticCurveTo(-12, 26, 0, 26);
			ctx.quadraticCurveTo(12, 26, 12, 2);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 7;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(-22, 0);
			ctx.quadraticCurveTo(0, 10, 22, 0);
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'mouth_frown',
		category: 'mouth',
		label: 'しょんぼり口',
		defaultColor: '#3a2414',
		defaultSecondaryColor: '#fb7185',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 162,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 7;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.arc(0, 12, 18, Math.PI + 0.4, -0.4);
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'mouth_grin',
		category: 'mouth',
		label: 'ニヤリ口',
		defaultColor: '#ffffff',
		defaultSecondaryColor: '#3a2414',
		defaultStrokeColor: '#3a2414',
		defaultX: 128,
		defaultY: 156,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 5;
			ctx.beginPath();
			ctx.moveTo(-30, -4);
			ctx.quadraticCurveTo(0, 8, 30, -4);
			ctx.quadraticCurveTo(22, 18, 0, 18);
			ctx.quadraticCurveTo(-22, 18, -30, -4);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},

	// Brows
	{
		id: 'brows_normal',
		category: 'brows',
		label: 'ふつう眉',
		defaultColor: '#5c4028',
		defaultSecondaryColor: '#5c4028',
		defaultStrokeColor: '#5c4028',
		defaultX: 128,
		defaultY: 94,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 6;
			ctx.lineCap = 'round';
			for (const dir of [-1, 1]) {
				ctx.beginPath();
				ctx.arc(dir * 34, 8, 16, Math.PI * 1.25, Math.PI * 1.75);
				ctx.stroke();
			}
			ctx.restore();
		},
	},
	{
		id: 'brows_angry',
		category: 'brows',
		label: 'おこ眉',
		defaultColor: '#5c4028',
		defaultSecondaryColor: '#5c4028',
		defaultStrokeColor: '#5c4028',
		defaultX: 128,
		defaultY: 96,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 7;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(-48, -6);
			ctx.lineTo(-18, 6);
			ctx.moveTo(48, -6);
			ctx.lineTo(18, 6);
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'brows_troubled',
		category: 'brows',
		label: '困り眉',
		defaultColor: '#5c4028',
		defaultSecondaryColor: '#5c4028',
		defaultStrokeColor: '#5c4028',
		defaultX: 128,
		defaultY: 96,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 7;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(-48, 6);
			ctx.lineTo(-18, -6);
			ctx.moveTo(48, 6);
			ctx.lineTo(18, -6);
			ctx.stroke();
			ctx.restore();
		},
	},

	// Cheeks & Effects
	{
		id: 'fx_blush',
		category: 'cheeks_fx',
		label: 'ほっぺピンク',
		defaultColor: '#ff8fa3',
		defaultSecondaryColor: '#ffccd5',
		defaultStrokeColor: '#ff8fa3',
		defaultX: 128,
		defaultY: 146,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.globalAlpha = 0.72;
			for (const dir of [-1, 1]) {
				ctx.beginPath();
				ctx.ellipse(dir * 52, 0, 18, 10, 0, 0, Math.PI * 2);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'fx_sweat',
		category: 'cheeks_fx',
		label: 'あせり汗',
		defaultColor: '#38bdf8',
		defaultSecondaryColor: '#e0f2fe',
		defaultStrokeColor: '#0369a1',
		defaultX: 196,
		defaultY: 84,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 5;
			ctx.beginPath();
			ctx.moveTo(0, -24);
			ctx.bezierCurveTo(18, 2, 18, 22, 0, 22);
			ctx.bezierCurveTo(-18, 22, -18, 2, 0, -24);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			ctx.fillStyle = p.secondaryColor;
			ctx.beginPath();
			ctx.ellipse(-4, 6, 3, 6, -0.3, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
		},
	},
	{
		id: 'fx_anger',
		category: 'cheeks_fx',
		label: '怒りマーク',
		defaultColor: '#ef4444',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#991b1b',
		defaultX: 196,
		defaultY: 64,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 7;
			ctx.lineCap = 'round';
			for (let i = 0; i < 4; i++) {
				ctx.save();
				ctx.rotate((i * Math.PI) / 2);
				ctx.beginPath();
				ctx.moveTo(-14, -4);
				ctx.quadraticCurveTo(-4, -4, -4, -14);
				ctx.stroke();
				ctx.restore();
			}
			ctx.restore();
		},
	},
	{
		id: 'fx_exclaim',
		category: 'cheeks_fx',
		label: 'びっくり (!)',
		defaultColor: '#ef4444',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#ffffff',
		defaultX: 204,
		defaultY: 68,
		render: (ctx, p) => {
			ctx.save();
			ctx.font = '900 58px sans-serif';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.lineJoin = 'round';
			ctx.lineWidth = 10;
			ctx.strokeStyle = p.strokeColor;
			ctx.strokeText('!', 0, 0);
			ctx.fillStyle = p.color;
			ctx.fillText('!', 0, 0);
			ctx.restore();
		},
	},
	{
		id: 'fx_question',
		category: 'cheeks_fx',
		label: 'はてな (?)',
		defaultColor: '#3b82f6',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#ffffff',
		defaultX: 204,
		defaultY: 68,
		render: (ctx, p) => {
			ctx.save();
			ctx.font = '900 56px sans-serif';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.lineJoin = 'round';
			ctx.lineWidth = 10;
			ctx.strokeStyle = p.strokeColor;
			ctx.strokeText('?', 0, 0);
			ctx.fillStyle = p.color;
			ctx.fillText('?', 0, 0);
			ctx.restore();
		},
	},
	{
		id: 'fx_sparkle',
		category: 'cheeks_fx',
		label: 'キラキラ星',
		defaultColor: '#facc15',
		defaultSecondaryColor: '#fef08a',
		defaultStrokeColor: '#ca8a04',
		defaultX: 200,
		defaultY: 68,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 4;
			drawStarPath(ctx, 0, 0, 24, 9, 4);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'fx_heart',
		category: 'cheeks_fx',
		label: 'ハートスタンプ',
		defaultColor: '#f43f5e',
		defaultSecondaryColor: '#fecdd3',
		defaultStrokeColor: '#ffffff',
		defaultX: 200,
		defaultY: 70,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 5;
			drawHeartPath(ctx, 0, 0, 24);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},

	// Accessories
	{
		id: 'acc_crown',
		category: 'accessories',
		label: 'おうかん',
		defaultColor: '#facc15',
		defaultSecondaryColor: '#ef4444',
		defaultStrokeColor: '#854d0e',
		defaultX: 128,
		defaultY: 50,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 6;
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo(-38, 16);
			ctx.lineTo(-44, -18);
			ctx.lineTo(-18, 0);
			ctx.lineTo(0, -24);
			ctx.lineTo(18, 0);
			ctx.lineTo(44, -18);
			ctx.lineTo(38, 16);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			ctx.fillStyle = p.secondaryColor;
			ctx.beginPath();
			ctx.arc(0, 4, 5, 0, Math.PI * 2);
			ctx.fill();
			ctx.restore();
		},
	},
	{
		id: 'acc_ribbon',
		category: 'accessories',
		label: 'リボン',
		defaultColor: '#fb7185',
		defaultSecondaryColor: '#ffe4e6',
		defaultStrokeColor: '#9f1239',
		defaultX: 174,
		defaultY: 66,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 5;
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo(0, 0);
			ctx.lineTo(-28, -16);
			ctx.lineTo(-28, 16);
			ctx.closePath();
			ctx.moveTo(0, 0);
			ctx.lineTo(28, -16);
			ctx.lineTo(28, 16);
			ctx.closePath();
			ctx.fill();
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(0, 0, 8, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'acc_sunglasses',
		category: 'accessories',
		label: 'サングラス',
		defaultColor: '#1e293b',
		defaultSecondaryColor: '#94a3b8',
		defaultStrokeColor: '#0f172a',
		defaultX: 128,
		defaultY: 120,
		render: (ctx, p) => {
			ctx.save();
			ctx.fillStyle = p.color;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 6;
			ctx.beginPath();
			ctx.roundRect(-62, -16, 52, 32, 8);
			ctx.roundRect(10, -16, 52, 32, 8);
			ctx.fill();
			ctx.stroke();
			ctx.beginPath();
			ctx.moveTo(-10, -6);
			ctx.lineTo(10, -6);
			ctx.stroke();
			ctx.strokeStyle = p.secondaryColor;
			ctx.lineWidth = 3;
			ctx.beginPath();
			ctx.moveTo(-50, -8);
			ctx.lineTo(-34, 8);
			ctx.moveTo(22, -8);
			ctx.lineTo(38, 8);
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'acc_halo',
		category: 'accessories',
		label: 'てんしのわ',
		defaultColor: '#fde047',
		defaultSecondaryColor: '#fef9c3',
		defaultStrokeColor: '#ca8a04',
		defaultX: 128,
		defaultY: 40,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 12;
			ctx.beginPath();
			ctx.ellipse(0, 0, 42, 12, 0, 0, Math.PI * 2);
			ctx.stroke();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 7;
			ctx.stroke();
			ctx.restore();
		},
	},
	{
		id: 'acc_headphones',
		category: 'accessories',
		label: 'ヘッドホン',
		defaultColor: '#3b82f6',
		defaultSecondaryColor: '#1e293b',
		defaultStrokeColor: '#1d4ed8',
		defaultX: 128,
		defaultY: 112,
		render: (ctx, p) => {
			ctx.save();
			ctx.strokeStyle = p.color;
			ctx.lineWidth = 10;
			ctx.beginPath();
			ctx.arc(0, 0, 82, Math.PI * 1.05, Math.PI * 1.95);
			ctx.stroke();
			ctx.fillStyle = p.secondaryColor;
			ctx.strokeStyle = p.strokeColor;
			ctx.lineWidth = 5;
			for (const dir of [-1, 1]) {
				ctx.beginPath();
				ctx.roundRect(dir * 82 - 12, -14, 24, 44, 10);
				ctx.fill();
				ctx.stroke();
			}
			ctx.restore();
		},
	},

	// Text stamp
	{
		id: 'text_stamp',
		category: 'text',
		label: '文字スタンプ',
		defaultColor: '#ef4444',
		defaultSecondaryColor: '#ffffff',
		defaultStrokeColor: '#ffffff',
		defaultX: 128,
		defaultY: 208,
		render: (ctx, p) => {
			const text = p.text || '草';
			ctx.save();
			ctx.font = '900 44px sans-serif';
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.lineJoin = 'round';
			ctx.lineWidth = 9;
			ctx.strokeStyle = p.strokeColor;
			ctx.strokeText(text, 0, 0);
			ctx.fillStyle = p.color;
			ctx.fillText(text, 0, 0);
			ctx.restore();
		},
	},
];

export const PART_MAP = new Map<string, PartDefinition>(
	PART_DEFINITIONS.map(def => [def.id, def]),
);

function presetPart(partId: string, overrides: Partial<PartInstance> = {}): PartInstance {
	const def = PART_MAP.get(partId);
	if (!def) {
		throw new Error(`Unknown partId: ${partId}`);
	}
	return makePartInstance(def, overrides);
}

export function createPartInstance(partId: string, overrides: Partial<PartInstance> = {}): PartInstance {
	return presetPart(partId, overrides);
}

export const PARTS_PRESETS: ReadonlyArray<PartsPreset> = [
	{
		id: 'nyanpuppu_normal',
		label: 'にゃんぷっぷー風 (通常)',
		parts: [
			presetPart('nyanpuppu_face'),
			presetPart('fx_blush'),
			presetPart('eyes_round'),
			presetPart('mouth_cat'),
		],
	},
	{
		id: 'nyanpuppu_sparkle',
		label: 'にゃんぷっぷー風 (キラキラ)',
		parts: [
			presetPart('nyanpuppu_face'),
			presetPart('fx_blush'),
			presetPart('eyes_sparkle'),
			presetPart('mouth_big_laugh'),
			presetPart('fx_sparkle', { x: 204, y: 66 }),
		],
	},
	{
		id: 'nyanpuppu_jitome',
		label: 'にゃんぷっぷー風 (ジト目)',
		parts: [
			presetPart('nyanpuppu_face'),
			presetPart('eyes_jitome'),
			presetPart('mouth_frown', { y: 158 }),
			presetPart('fx_sweat'),
		],
	},
	{
		id: 'nyanpuppu_surprise',
		label: 'にゃんぷっぷー風 (びっくり)',
		parts: [
			presetPart('nyanpuppu_face'),
			presetPart('eyes_surprised'),
			presetPart('mouth_o'),
			presetPart('fx_exclaim'),
		],
	},
	{
		id: 'round_smile',
		label: '丸顔スマイル',
		parts: [
			presetPart('round_face'),
			presetPart('fx_blush', { y: 142 }),
			presetPart('eyes_happy'),
			presetPart('mouth_smile', { y: 148 }),
		],
	},
	{
		id: 'speech_callout',
		label: '吹き出しスタンプ',
		parts: [
			presetPart('speech_round'),
			presetPart('text_stamp', { y: 116, text: 'なるほど', color: '#1e293b', strokeColor: '#ffffff' }),
		],
	},
];

export function renderPart(ctx: CanvasRenderingContext2D, part: PartInstance): void {
	if (!part.visible) return;
	const def = PART_MAP.get(part.partId);
	if (!def) return;
	ctx.save();
	ctx.translate(part.x, part.y);
	ctx.rotate((part.rotation * Math.PI) / 180);
	ctx.scale(part.scaleX * (part.flipX ? -1 : 1), part.scaleY);
	def.render(ctx, part);
	ctx.restore();
}

export function renderPartsEmoji(canvas: HTMLCanvasElement, parts: ReadonlyArray<PartInstance>): void {
	const size = canvas.width || CANVAS_SIZE;
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	ctx.clearRect(0, 0, size, size);
	const scale = size / CANVAS_SIZE;
	ctx.save();
	ctx.scale(scale, scale);
	for (const part of parts) {
		renderPart(ctx, part);
	}
	ctx.restore();
}

export function partsToDrawLayers(parts: ReadonlyArray<PartInstance>): DrawLayer[] {
	const layers: DrawLayer[] = [];
	for (const part of parts) {
		const def = PART_MAP.get(part.partId);
		if (!def) continue;
		if (part.category === 'text') {
			layers.push({
				id: `layer_${Math.random().toString(36).slice(2, 10)}`,
				name: part.text || def.label,
				kind: 'text',
				visible: part.visible,
				locked: false,
				opacity: 1,
				blendMode: 'source-over',
				x: part.x,
				y: part.y,
				scaleX: part.scaleX,
				scaleY: part.scaleY,
				rotation: part.rotation,
				text: part.text || '草',
				fontFamily: 'sans-serif',
				fontSize: 44,
				fontWeight: '900',
				color: part.color,
				strokeColor: part.strokeColor,
				strokeWidth: 9,
			});
			continue;
		}

		let imageDataUrl: string | null = null;
		if (typeof window !== 'undefined' && typeof window.document !== 'undefined') {
			const c = window.document.createElement('canvas');
			c.width = CANVAS_SIZE;
			c.height = CANVAS_SIZE;
			const ctx = c.getContext('2d');
			if (ctx) {
				renderPart(ctx, part);
				imageDataUrl = c.toDataURL('image/png');
			}
		}
		layers.push({
			id: `layer_${Math.random().toString(36).slice(2, 10)}`,
			name: def.label,
			kind: 'raster',
			visible: part.visible,
			locked: false,
			opacity: 1,
			blendMode: 'source-over',
			x: 0,
			y: 0,
			scaleX: 1,
			scaleY: 1,
			rotation: 0,
			imageDataUrl,
		});
	}
	return layers;
}
