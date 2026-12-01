/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { CANVAS_SIZE } from './animations.js';
import type { TextConfig } from './types.js';

export const TEXT_PRESETS: ReadonlyArray<{ label: string; text: string; fillColor: string; fillColor2?: string; fillType?: TextConfig['fillType'] }> = [
	{ label: '草', text: '草', fillColor: '#22c55e' },
	{ label: 'わかる', text: 'わか\nる', fillColor: '#3b82f6' },
	{ label: '神', text: '神', fillColor: '#f59e0b', fillColor2: '#ef4444', fillType: 'gradient' },
	{ label: 'それな', text: 'それ\nな', fillColor: '#ec4899' },
	{ label: 'なるほど', text: 'なる\nほど', fillColor: '#06b6d4' },
	{ label: '感謝', text: '感謝', fillColor: '#f43f5e' },
	{ label: '尊い', text: '尊い', fillColor: '#a855f7', fillColor2: '#ec4899', fillType: 'gradient' },
	{ label: '了解', text: '了解', fillColor: '#10b981' },
	{ label: '進捗', text: '進捗', fillColor: '#eab308' },
	{ label: 'おつかれ', text: 'おつ\nかれ', fillColor: '#6366f1' },
];

function createFillStyle(
	ctx: CanvasRenderingContext2D,
	config: TextConfig,
	width: number,
	height: number,
): string | CanvasGradient {
	if (config.fillType === 'solid') {
		return config.fillColor;
	}
	const rad = (config.gradientAngle * Math.PI) / 180;
	const cx = width / 2;
	const cy = height / 2;
	const r = Math.max(width, height) / 2;
	const grad = ctx.createLinearGradient(
		cx - Math.cos(rad) * r,
		cy - Math.sin(rad) * r,
		cx + Math.cos(rad) * r,
		cy + Math.sin(rad) * r,
	);
	if (config.fillType === 'rainbow') {
		grad.addColorStop(0, '#ff3b30');
		grad.addColorStop(0.2, '#ff9500');
		grad.addColorStop(0.4, '#ffcc00');
		grad.addColorStop(0.6, '#34c759');
		grad.addColorStop(0.8, '#007aff');
		grad.addColorStop(1, '#af52de');
	} else {
		grad.addColorStop(0, config.fillColor);
		grad.addColorStop(1, config.fillColor2);
	}
	return grad;
}

function measureWithSpacing(ctx: CanvasRenderingContext2D, line: string, letterSpacing: number): number {
	if (line.length === 0) return 1;
	if (letterSpacing === 0) return Math.max(1, ctx.measureText(line).width);
	let total = 0;
	const chars = Array.from(line);
	for (let i = 0; i < chars.length; i++) {
		total += ctx.measureText(chars[i]).width;
		if (i < chars.length - 1) total += letterSpacing;
	}
	return Math.max(1, total);
}

function drawLineText(
	ctx: CanvasRenderingContext2D,
	line: string,
	x: number,
	y: number,
	letterSpacing: number,
	stroke: boolean,
): void {
	if (letterSpacing === 0) {
		if (stroke) ctx.strokeText(line, x, y);
		else ctx.fillText(line, x, y);
		return;
	}
	const chars = Array.from(line);
	let curX = x;
	for (const ch of chars) {
		if (stroke) ctx.strokeText(ch, curX, y);
		else ctx.fillText(ch, curX, y);
		curX += ctx.measureText(ch).width + letterSpacing;
	}
}

export function renderTextEmoji(canvas: HTMLCanvasElement, config: TextConfig): void {
	const size = canvas.width || CANVAS_SIZE;
	const ctx = canvas.getContext('2d');
	if (!ctx) return;

	ctx.clearRect(0, 0, size, size);

	// Optional background
	if (config.bgType !== 'transparent') {
		ctx.save();
		ctx.fillStyle = config.bgColor;
		if (config.bgType === 'rounded') {
			const r = size * 0.16;
			ctx.beginPath();
			ctx.roundRect(4, 4, size - 8, size - 8, r);
			ctx.fill();
		} else {
			ctx.fillRect(0, 0, size, size);
		}
		ctx.restore();
	}

	const rawLines = (config.text || ' ').replace(/\r\n/g, '\n').split('\n');
	const lines = rawLines.length > 0 ? rawLines : [' '];
	const pad = Math.max(4, Math.min(size * 0.35, config.padding));
	const boxW = Math.max(16, size - pad * 2);
	const boxH = Math.max(16, size - pad * 2);

	const baseFontPx = 120;
	const fontStr = `${config.italic ? 'italic ' : ''}${config.fontWeight} ${baseFontPx}px ${config.fontFamily}`;

	const offscreen = window.document.createElement('canvas');
	offscreen.width = size;
	offscreen.height = size;
	const oCtx = offscreen.getContext('2d');
	if (!oCtx) return;

	oCtx.font = fontStr;
	oCtx.textBaseline = 'middle';
	oCtx.textAlign = 'left';
	oCtx.lineJoin = 'round';
	oCtx.lineCap = 'round';

	const fillStyle = createFillStyle(oCtx, config, size, size);

	if (config.vertical) {
		// Vertical columns right-to-left
		const colCount = lines.length;
		const colSlotW = boxW / colCount;
		for (let c = 0; c < colCount; c++) {
			const chars = Array.from(lines[colCount - 1 - c]);
			if (chars.length === 0) continue;
			const charStep = baseFontPx * config.lineHeight;
			const rawH = Math.max(baseFontPx, chars.length * charStep);
			const rawW = Math.max(...chars.map(ch => Math.max(baseFontPx * 0.5, oCtx.measureText(ch).width)));

			let sx = colSlotW / rawW;
			let sy = boxH / rawH;
			if (config.fitMode === 'contain') {
				const u = Math.min(sx, sy);
				sx = u;
				sy = u;
			}

			const colCenterX = pad + colSlotW * c + colSlotW / 2;
			const startY = pad + (boxH - rawH * sy) / 2 + (baseFontPx * sy) / 2;

			oCtx.save();
			oCtx.translate(colCenterX, startY);
			oCtx.scale(sx, sy);
			for (let r = 0; r < chars.length; r++) {
				const ch = chars[r];
				const cw = oCtx.measureText(ch).width;
				const cy = r * charStep;
				const cx = -cw / 2;
				if (config.stroke2Width > 0) {
					oCtx.lineWidth = (config.strokeWidth + config.stroke2Width * 2) / Math.max(0.15, Math.min(sx, sy));
					oCtx.strokeStyle = config.stroke2Color;
					oCtx.strokeText(ch, cx, cy);
				}
				if (config.strokeWidth > 0) {
					oCtx.lineWidth = config.strokeWidth / Math.max(0.15, Math.min(sx, sy));
					oCtx.strokeStyle = config.strokeColor;
					oCtx.strokeText(ch, cx, cy);
				}
				oCtx.fillStyle = fillStyle;
				oCtx.fillText(ch, cx, cy);
			}
			oCtx.restore();
		}
	} else {
		const lineCount = lines.length;
		const slotH = boxH / (lineCount === 1 ? 1 : (lineCount - 1) * config.lineHeight + 1);
		const lineWidths = lines.map(l => measureWithSpacing(oCtx, l, config.letterSpacing));
		const maxLineW = Math.max(...lineWidths, 1);

		for (let i = 0; i < lineCount; i++) {
			const line = lines[i];
			const lw = lineWidths[i];
			const refW = config.fitMode === 'megamoji' ? lw : maxLineW;
			let sx = boxW / refW;
			let sy = slotH / baseFontPx;
			if (config.fitMode === 'contain') {
				const u = Math.min(sx, sy);
				sx = u;
				sy = u;
			}

			const drawnW = lw * sx;
			let startX = pad;
			if (config.align === 'center') {
				startX = pad + (boxW - drawnW) / 2;
			} else if (config.align === 'right') {
				startX = pad + boxW - drawnW;
			}

			const totalBlockH = slotH * ((lineCount - 1) * config.lineHeight + 1);
			const topY = pad + (boxH - totalBlockH) / 2;
			const centerY = topY + slotH * (i * config.lineHeight + 0.5);

			oCtx.save();
			oCtx.translate(startX, centerY);
			oCtx.scale(sx, sy);

			const scaleFactor = Math.max(0.2, Math.min(sx, sy));
			if (config.stroke2Width > 0) {
				oCtx.lineWidth = (config.strokeWidth + config.stroke2Width * 2) / scaleFactor;
				oCtx.strokeStyle = config.stroke2Color;
				drawLineText(oCtx, line, 0, 0, config.letterSpacing, true);
			}
			if (config.strokeWidth > 0) {
				oCtx.lineWidth = config.strokeWidth / scaleFactor;
				oCtx.strokeStyle = config.strokeColor;
				drawLineText(oCtx, line, 0, 0, config.letterSpacing, true);
			}
			oCtx.fillStyle = fillStyle;
			drawLineText(oCtx, line, 0, 0, config.letterSpacing, false);
			oCtx.restore();
		}
	}

	ctx.save();
	if (config.shadowEnabled) {
		ctx.shadowColor = config.shadowColor;
		ctx.shadowOffsetX = config.shadowOffsetX;
		ctx.shadowOffsetY = config.shadowOffsetY;
		ctx.shadowBlur = config.shadowBlur;
	}
	ctx.drawImage(offscreen, 0, 0);
	ctx.restore();
}
