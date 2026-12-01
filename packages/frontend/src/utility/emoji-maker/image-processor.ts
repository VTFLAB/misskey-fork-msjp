/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { CANVAS_SIZE } from './animations.js';
import type { ImageConfig } from './types.js';

function parseHexColor(hex: string): [number, number, number] {
	const cleaned = hex.replace('#', '');
	if (cleaned.length === 3) {
		return [
			parseInt(cleaned[0] + cleaned[0], 16) || 0,
			parseInt(cleaned[1] + cleaned[1], 16) || 0,
			parseInt(cleaned[2] + cleaned[2], 16) || 0,
		];
	}
	if (cleaned.length >= 6) {
		return [
			parseInt(cleaned.slice(0, 2), 16) || 0,
			parseInt(cleaned.slice(2, 4), 16) || 0,
			parseInt(cleaned.slice(4, 6), 16) || 0,
		];
	}
	return [255, 255, 255];
}

export function sampleCornerColor(img: HTMLImageElement): string {
	const c = window.document.createElement('canvas');
	c.width = 16;
	c.height = 16;
	const ctx = c.getContext('2d');
	if (!ctx) return '#ffffff';
	ctx.drawImage(img, 0, 0, 16, 16);
	const px = ctx.getImageData(0, 0, 1, 1).data;
	const toHex = (n: number) => n.toString(16).padStart(2, '0');
	return `#${toHex(px[0])}${toHex(px[1])}${toHex(px[2])}`;
}

function applyChromaKey(canvas: HTMLCanvasElement, hex: string, tolerance: number, feather: number): void {
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
	const data = imgData.data;
	const [kr, kg, kb] = parseHexColor(hex);
	const maxDist = (tolerance / 100) * 441.67;
	const featherRange = Math.max(1, (feather / 100) * 140);

	for (let i = 0; i < data.length; i += 4) {
		if (data[i + 3] === 0) continue;
		const dr = data[i] - kr;
		const dg = data[i + 1] - kg;
		const db = data[i + 2] - kb;
		const dist = Math.sqrt(dr * dr + dg * dg + db * db);
		if (dist <= maxDist) {
			data[i + 3] = 0;
		} else if (dist < maxDist + featherRange) {
			const factor = (dist - maxDist) / featherRange;
			data[i + 3] = Math.round(data[i + 3] * factor);
		}
	}
	ctx.putImageData(imgData, 0, 0);
}

function trimCanvasBounds(source: HTMLCanvasElement): HTMLCanvasElement {
	const w = source.width;
	const h = source.height;
	const ctx = source.getContext('2d');
	if (!ctx) return source;
	const data = ctx.getImageData(0, 0, w, h).data;

	let minX = w;
	let minY = h;
	let maxX = -1;
	let maxY = -1;

	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			const a = data[(y * w + x) * 4 + 3];
			if (a > 8) {
				if (x < minX) minX = x;
				if (x > maxX) maxX = x;
				if (y < minY) minY = y;
				if (y > maxY) maxY = y;
			}
		}
	}
	if (maxX < minX || maxY < minY) return source;

	const bw = maxX - minX + 1;
	const bh = maxY - minY + 1;
	const out = window.document.createElement('canvas');
	out.width = w;
	out.height = h;
	const oCtx = out.getContext('2d');
	if (!oCtx) return source;

	const pad = 8;
	const avail = w - pad * 2;
	const scale = Math.min(avail / bw, avail / bh);
	const dw = bw * scale;
	const dh = bh * scale;
	oCtx.drawImage(source, minX, minY, bw, bh, (w - dw) / 2, (h - dh) / 2, dw, dh);
	return out;
}

export function renderImageEmoji(
	canvas: HTMLCanvasElement,
	img: HTMLImageElement | null,
	config: ImageConfig,
): void {
	const size = canvas.width || CANVAS_SIZE;
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	ctx.clearRect(0, 0, size, size);

	if (!img) return;
	const iw = img.naturalWidth || img.width || size;
	const ih = img.naturalHeight || img.height || size;
	if (iw === 0 || ih === 0) return;

	const work = window.document.createElement('canvas');
	work.width = size;
	work.height = size;
	const wCtx = work.getContext('2d');
	if (!wCtx) return;

	let drawW = size;
	let drawH = size;
	if (config.fit === 'contain') {
		const s = Math.min(size / iw, size / ih);
		drawW = iw * s;
		drawH = ih * s;
	} else if (config.fit === 'cover') {
		const s = Math.max(size / iw, size / ih);
		drawW = iw * s;
		drawH = ih * s;
	}

	wCtx.save();
	wCtx.filter = `brightness(${config.brightness}%) contrast(${config.contrast}%) saturate(${config.saturate}%) hue-rotate(${config.hue}deg)`;
	wCtx.translate(size / 2 + config.offsetX, size / 2 + config.offsetY);
	wCtx.rotate((config.rotation * Math.PI) / 180);
	wCtx.scale(config.scale * (config.flipX ? -1 : 1), config.scale * (config.flipY ? -1 : 1));
	wCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
	wCtx.restore();

	if (config.chromaKeyEnabled) {
		applyChromaKey(work, config.chromaKeyColor, config.chromaKeyTolerance, config.chromaKeyFeather);
	}

	const finalWork = config.autoTrim ? trimCanvasBounds(work) : work;
	ctx.drawImage(finalWork, 0, 0);

	if (config.overlayText.trim().length > 0) {
		const text = config.overlayText.trim();
		ctx.save();
		ctx.font = `900 44px sans-serif`;
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.lineJoin = 'round';
		const maxW = size - 24;
		const measured = Math.max(1, ctx.measureText(text).width);
		const sx = Math.min(1.2, maxW / measured);
		const y = config.overlayTextPos === 'top' ? 38 : config.overlayTextPos === 'center' ? size / 2 : size - 36;
		ctx.translate(size / 2, y);
		ctx.scale(sx, 1);
		ctx.lineWidth = 8 / Math.max(0.3, sx);
		ctx.strokeStyle = config.overlayTextStroke;
		ctx.strokeText(text, 0, 0);
		ctx.fillStyle = config.overlayTextColor;
		ctx.fillText(text, 0, 0);
		ctx.restore();
	}
}
