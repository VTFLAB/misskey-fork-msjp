/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { encodeApng } from './apng-encoder.js';
import { encodeGif } from './gif-encoder.js';
import type { AnimationConfig, AnimationType, EffectConfig, ExportFormat, ExportSize } from './types.js';

export const CANVAS_SIZE = 256;

export const ANIMATION_TYPES: ReadonlyArray<AnimationType> = [
	'none',
	'bounce',
	'jump',
	'shake',
	'vibrate',
	'spin',
	'spin-reverse',
	'wobble',
	'pulse',
	'jelly',
	'slide-left',
	'slide-up',
	'rainbow',
	'blink',
	'wave',
	'flip-x',
	'pop',
];

function createCanvas(size: number): HTMLCanvasElement {
	const c = window.document.createElement('canvas');
	c.width = size;
	c.height = size;
	return c;
}

function seededNoise(seed: number): number {
	const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
	return x - Math.floor(x);
}

function applySpriteOutline(
	source: HTMLCanvasElement,
	color: string,
	width: number,
): HTMLCanvasElement {
	if (width <= 0) return source;
	const size = source.width;
	const out = createCanvas(size);
	const ctx = out.getContext('2d');
	if (!ctx) return source;

	// Tint mask canvas once
	const tint = createCanvas(size);
	const tCtx = tint.getContext('2d');
	if (!tCtx) return source;
	tCtx.drawImage(source, 0, 0);
	tCtx.globalCompositeOperation = 'source-in';
	tCtx.fillStyle = color;
	tCtx.fillRect(0, 0, size, size);

	const steps = width >= 6 ? 16 : 8;
	for (let i = 0; i < steps; i++) {
		const angle = (i / steps) * Math.PI * 2;
		const dx = Math.cos(angle) * width;
		const dy = Math.sin(angle) * width;
		ctx.drawImage(tint, dx, dy);
	}
	ctx.drawImage(source, 0, 0);
	return out;
}

function drawSpeedlines(
	ctx: CanvasRenderingContext2D,
	size: number,
	color: string,
	t: number,
): void {
	const cx = size / 2;
	const cy = size / 2;
	const count = 20;
	ctx.save();
	ctx.strokeStyle = color;
	ctx.lineCap = 'round';
	for (let i = 0; i < count; i++) {
		const jitter = seededNoise(i + Math.floor(t * 12) * 31);
		const angle = ((i + jitter * 0.5) / count) * Math.PI * 2;
		const inner = size * (0.31 + jitter * 0.08);
		const outer = size * 0.72;
		ctx.lineWidth = 2 + jitter * 3;
		ctx.globalAlpha = 0.5 + jitter * 0.4;
		ctx.beginPath();
		ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
		ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
		ctx.stroke();
	}
	ctx.restore();
}

function drawSparkles(
	ctx: CanvasRenderingContext2D,
	size: number,
	color: string,
	t: number,
): void {
	const spots = [
		{ x: 0.18, y: 0.2, phase: 0.0 },
		{ x: 0.84, y: 0.22, phase: 0.25 },
		{ x: 0.15, y: 0.78, phase: 0.5 },
		{ x: 0.85, y: 0.76, phase: 0.75 },
		{ x: 0.52, y: 0.11, phase: 0.4 },
	];
	ctx.save();
	ctx.fillStyle = color;
	for (const s of spots) {
		const wave = Math.sin((t + s.phase) * Math.PI * 2);
		const r = (size * 0.045) * (0.35 + Math.max(0, wave) * 0.85);
		const x = s.x * size;
		const y = s.y * size;
		ctx.globalAlpha = 0.45 + Math.max(0, wave) * 0.55;
		ctx.beginPath();
		ctx.moveTo(x, y - r);
		ctx.quadraticCurveTo(x, y, x + r, y);
		ctx.quadraticCurveTo(x, y, x, y + r);
		ctx.quadraticCurveTo(x, y, x - r, y);
		ctx.quadraticCurveTo(x, y, x, y - r);
		ctx.closePath();
		ctx.fill();
	}
	ctx.restore();
}

function applyPixelate(canvas: HTMLCanvasElement, level: number): void {
	if (level <= 1) return;
	const size = canvas.width;
	const smallSize = Math.max(8, Math.round(size / level));
	const tmp = createCanvas(smallSize);
	const tCtx = tmp.getContext('2d');
	const ctx = canvas.getContext('2d');
	if (!tCtx || !ctx) return;
	tCtx.imageSmoothingEnabled = false;
	tCtx.drawImage(canvas, 0, 0, smallSize, smallSize);
	ctx.clearRect(0, 0, size, size);
	ctx.save();
	ctx.imageSmoothingEnabled = false;
	ctx.drawImage(tmp, 0, 0, size, size);
	ctx.restore();
}

function applyGlitch(canvas: HTMLCanvasElement, t: number): void {
	const size = canvas.width;
	const src = createCanvas(size);
	const sCtx = src.getContext('2d');
	const ctx = canvas.getContext('2d');
	if (!sCtx || !ctx) return;
	sCtx.drawImage(canvas, 0, 0);

	const step = Math.floor(t * 16);
	ctx.clearRect(0, 0, size, size);

	// Base slightly shifted
	const baseShift = (seededNoise(step * 7 + 1) - 0.5) * 8;
	ctx.drawImage(src, baseShift, 0);

	// RGB channel echoes
	ctx.save();
	ctx.globalAlpha = 0.45;
	ctx.globalCompositeOperation = 'lighter';
	ctx.drawImage(src, -6 + (seededNoise(step * 3) - 0.5) * 6, -1);
	ctx.drawImage(src, 6 + (seededNoise(step * 5) - 0.5) * 6, 1);
	ctx.restore();

	// Horizontal slice shifts
	const slices = 4;
	for (let i = 0; i < slices; i++) {
		const sy = Math.floor(seededNoise(step * 11 + i * 17) * (size - 24));
		const sh = 6 + Math.floor(seededNoise(step * 13 + i * 19) * 18);
		const dx = (seededNoise(step * 23 + i * 29) - 0.5) * 26;
		ctx.clearRect(0, sy, size, sh);
		ctx.drawImage(src, 0, sy, size, sh, dx, sy, size, sh);
	}
}

export function isAnimatedSetup(animation: AnimationConfig, effects: EffectConfig): boolean {
	return animation.type !== 'none'
		|| effects.speedlinesEnabled
		|| effects.sparkleEnabled
		|| effects.glitchEnabled;
}

export function renderAnimatedFrame(
	baseCanvas: HTMLCanvasElement,
	targetCanvas: HTMLCanvasElement,
	t: number,
	animation: AnimationConfig,
	effects: EffectConfig,
): void {
	const size = targetCanvas.width;
	const ctx = targetCanvas.getContext('2d');
	if (!ctx) return;

	ctx.clearRect(0, 0, size, size);
	if (animation.background === 'solid') {
		ctx.fillStyle = animation.backgroundColor;
		ctx.fillRect(0, 0, size, size);
	}

	// Pre-process base at work resolution
	const work = createCanvas(size);
	const wCtx = work.getContext('2d');
	if (!wCtx) return;
	wCtx.drawImage(baseCanvas, 0, 0, size, size);

	const outlined = effects.outlineEnabled
		? applySpriteOutline(work, effects.outlineColor, Math.max(1, Math.round((effects.outlineWidth * size) / CANVAS_SIZE)))
		: work;

	if (effects.speedlinesEnabled) {
		drawSpeedlines(ctx, size, effects.speedlinesColor, t);
	}

	const intensity = Math.max(0.2, Math.min(2, animation.intensity));
	const angleRad = t * Math.PI * 2;
	let tx = 0;
	let ty = 0;
	let sx = 1;
	let sy = 1;
	let rot = 0;
	let alpha = 1;
	let extraHue = 0;

	switch (animation.type) {
		case 'bounce': {
			const b = Math.abs(Math.sin(angleRad));
			ty = -b * size * 0.14 * intensity;
			const squash = Math.cos(angleRad * 2);
			sx = 1 + squash * 0.08 * intensity;
			sy = 1 - squash * 0.08 * intensity;
			break;
		}
		case 'jump': {
			const phase = (t * 1.0) % 1;
			if (phase < 0.2) {
				sy = 1 - 0.18 * intensity * (phase / 0.2);
				sx = 1 + 0.12 * intensity * (phase / 0.2);
				ty = size * 0.06 * intensity * (phase / 0.2);
			} else if (phase < 0.85) {
				const p = (phase - 0.2) / 0.65;
				const arc = Math.sin(p * Math.PI);
				ty = -arc * size * 0.22 * intensity;
				sx = 1 - arc * 0.08 * intensity;
				sy = 1 + arc * 0.1 * intensity;
			} else {
				const p = (phase - 0.85) / 0.15;
				sy = 1 - 0.14 * intensity * (1 - p);
				sx = 1 + 0.1 * intensity * (1 - p);
			}
			break;
		}
		case 'shake': {
			tx = Math.sin(angleRad * 2) * size * 0.09 * intensity;
			rot = Math.sin(angleRad * 2) * 0.1 * intensity;
			break;
		}
		case 'vibrate': {
			const idx = Math.floor(t * 24);
			tx = (seededNoise(idx * 17 + 1) - 0.5) * size * 0.12 * intensity;
			ty = (seededNoise(idx * 31 + 7) - 0.5) * size * 0.12 * intensity;
			break;
		}
		case 'spin': {
			rot = angleRad;
			break;
		}
		case 'spin-reverse': {
			rot = -angleRad;
			break;
		}
		case 'wobble': {
			rot = Math.sin(angleRad) * 0.28 * intensity;
			tx = Math.sin(angleRad) * size * 0.05 * intensity;
			break;
		}
		case 'pulse': {
			const s = 1 + Math.sin(angleRad) * 0.16 * intensity;
			sx = s;
			sy = s;
			break;
		}
		case 'jelly': {
			sx = 1 + Math.sin(angleRad) * 0.22 * intensity;
			sy = 1 - Math.sin(angleRad) * 0.2 * intensity;
			break;
		}
		case 'slide-left': {
			tx = (0.5 - t) * size * 1.4;
			break;
		}
		case 'slide-up': {
			ty = (0.5 - t) * size * 1.4;
			break;
		}
		case 'rainbow': {
			extraHue = t * 360;
			break;
		}
		case 'blink': {
			alpha = t < 0.65 ? 1 : 0.15;
			break;
		}
		case 'wave': {
			ty = Math.sin(angleRad) * size * 0.09 * intensity;
			rot = Math.cos(angleRad) * 0.12 * intensity;
			break;
		}
		case 'flip-x': {
			const c = Math.cos(angleRad);
			sx = Math.abs(c) < 0.08 ? (c >= 0 ? 0.08 : -0.08) : c;
			break;
		}
		case 'pop': {
			const p = t;
			const s = p < 0.35
				? 0.6 + (p / 0.35) * 0.55 * intensity
				: 1 + Math.sin(((p - 0.35) / 0.65) * Math.PI) * 0.12;
			sx = s;
			sy = s;
			break;
		}
		case 'none':
		default:
			break;
	}

	const filterParts: string[] = [];
	const totalHue = effects.hueShift + extraHue;
	if (totalHue !== 0) {
		filterParts.push(`hue-rotate(${totalHue}deg)`);
	}
	if (effects.colorFilter === 'mono') {
		filterParts.push('grayscale(100%)');
	} else if (effects.colorFilter === 'sepia') {
		filterParts.push('sepia(100%)');
	}

	const drawSprite = (drawCtx: CanvasRenderingContext2D, offsetX = 0, offsetY = 0) => {
		drawCtx.save();
		drawCtx.globalAlpha = alpha;
		if (filterParts.length > 0) {
			drawCtx.filter = filterParts.join(' ');
		}
		if (effects.neonEnabled) {
			drawCtx.shadowColor = effects.neonColor;
			drawCtx.shadowBlur = Math.max(4, Math.round((14 * size) / CANVAS_SIZE));
		} else if (effects.shadowEnabled) {
			drawCtx.shadowColor = effects.shadowColor;
			drawCtx.shadowBlur = Math.max(1, Math.round((effects.shadowBlur * size) / CANVAS_SIZE));
			drawCtx.shadowOffsetY = Math.round((4 * size) / CANVAS_SIZE);
		}
		drawCtx.translate(size / 2 + tx + offsetX, size / 2 + ty + offsetY);
		drawCtx.rotate(rot);
		drawCtx.scale(sx, sy);
		drawCtx.drawImage(outlined, -size / 2, -size / 2, size, size);
		drawCtx.restore();
	};

	if (animation.type === 'slide-left') {
		drawSprite(ctx, -size * 1.4, 0);
		drawSprite(ctx, 0, 0);
		drawSprite(ctx, size * 1.4, 0);
	} else if (animation.type === 'slide-up') {
		drawSprite(ctx, 0, -size * 1.4);
		drawSprite(ctx, 0, 0);
		drawSprite(ctx, 0, size * 1.4);
	} else {
		drawSprite(ctx);
	}

	if (effects.pixelateLevel >= 2) {
		applyPixelate(targetCanvas, effects.pixelateLevel);
	}
	if (effects.glitchEnabled) {
		applyGlitch(targetCanvas, t);
	}
	if (effects.sparkleEnabled) {
		drawSparkles(ctx, size, effects.sparkleColor, t);
	}
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
	return new Promise((resolve, reject) => {
		canvas.toBlob(blob => {
			if (blob) {
				resolve(blob);
			} else {
				reject(new Error(`Failed to encode ${mime}`));
			}
		}, mime, quality);
	});
}

export async function exportEmojiBlob(
	baseCanvas: HTMLCanvasElement,
	animation: AnimationConfig,
	effects: EffectConfig,
	options: { format: ExportFormat; size: ExportSize },
): Promise<{ blob: Blob; mime: string; ext: string }> {
	const { format, size } = options;
	const frameCanvas = createCanvas(size);

	if (format === 'png' || format === 'webp') {
		renderAnimatedFrame(baseCanvas, frameCanvas, 0, animation, effects);
		const mime = format === 'webp' ? 'image/webp' : 'image/png';
		const blob = await canvasToBlob(frameCanvas, mime, format === 'webp' ? 0.92 : undefined);
		return { blob, mime, ext: format };
	}

	const frameCount = isAnimatedSetup(animation, effects)
		? Math.max(2, Math.min(30, Math.round(animation.frames)))
		: 1;
	const delayMs = Math.max(20, Math.round(1000 / Math.max(1, animation.fps)));
	const frameCtx = frameCanvas.getContext('2d');
	if (!frameCtx) throw new Error('2D context unavailable');

	const frames: Array<{ rgba: Uint8ClampedArray; delayMs: number }> = [];
	for (let i = 0; i < frameCount; i++) {
		const t = frameCount === 1 ? 0 : i / frameCount;
		renderAnimatedFrame(baseCanvas, frameCanvas, t, animation, effects);
		const imgData = frameCtx.getImageData(0, 0, size, size);
		frames.push({ rgba: imgData.data, delayMs });
	}

	if (format === 'gif') {
		const blob = encodeGif({ width: size, height: size, frames, loops: 0 });
		return { blob, mime: 'image/gif', ext: 'gif' };
	}

	const blob = await encodeApng({ width: size, height: size, frames, loops: 0 });
	return { blob, mime: 'image/apng', ext: 'png' };
}
