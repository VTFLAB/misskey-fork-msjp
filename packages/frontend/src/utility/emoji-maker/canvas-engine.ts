/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import { CANVAS_SIZE } from './animations.js';
import type { DrawLayer, DrawShapeLayer, DrawTextLayer } from './types.js';

export function createLayerCanvas(size = CANVAS_SIZE): HTMLCanvasElement {
	const c = window.document.createElement('canvas');
	c.width = size;
	c.height = size;
	return c;
}

export function loadDataUrlIntoCanvas(dataUrl: string, canvas: HTMLCanvasElement): Promise<void> {
	return new Promise((resolve) => {
		const ctx = canvas.getContext('2d');
		if (!ctx) {
			resolve();
			return;
		}
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		const img = new Image();
		img.onload = () => {
			ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
			resolve();
		};
		img.onerror = () => resolve();
		img.src = dataUrl;
	});
}

function drawShapePath(ctx: CanvasRenderingContext2D, layer: DrawShapeLayer): void {
	const hw = layer.width / 2;
	const hh = layer.height / 2;
	ctx.beginPath();
	switch (layer.shapeType) {
		case 'rect':
			ctx.rect(-hw, -hh, layer.width, layer.height);
			break;
		case 'roundRect':
			ctx.roundRect(-hw, -hh, layer.width, layer.height, Math.min(hw, hh) * 0.35);
			break;
		case 'ellipse':
			ctx.ellipse(0, 0, Math.max(2, hw), Math.max(2, hh), 0, 0, Math.PI * 2);
			break;
		case 'line':
			ctx.moveTo(-hw, 0);
			ctx.lineTo(hw, 0);
			break;
		case 'star': {
			const outerR = Math.min(hw, hh);
			const innerR = outerR * 0.45;
			for (let i = 0; i < 10; i++) {
				const r = i % 2 === 0 ? outerR : innerR;
				const a = (i * Math.PI) / 5 - Math.PI / 2;
				const px = Math.cos(a) * r;
				const py = Math.sin(a) * r;
				if (i === 0) ctx.moveTo(px, py);
				else ctx.lineTo(px, py);
			}
			ctx.closePath();
			break;
		}
		case 'heart': {
			const s = Math.min(hw, hh);
			ctx.moveTo(0, s * 0.65);
			ctx.bezierCurveTo(-s * 1.15, s * 0.05, -s * 0.95, -s * 0.85, 0, -s * 0.25);
			ctx.bezierCurveTo(s * 0.95, -s * 0.85, s * 1.15, s * 0.05, 0, s * 0.65);
			ctx.closePath();
			break;
		}
		case 'bubble': {
			const bodyH = layer.height * 0.8;
			const top = -hh;
			const bottom = top + bodyH;
			ctx.roundRect(-hw, top, layer.width, bodyH, Math.min(hw, bodyH / 2) * 0.45);
			ctx.moveTo(-hw * 0.28, bottom - 2);
			ctx.lineTo(-hw * 0.48, hh);
			ctx.lineTo(hw * 0.06, bottom - 2);
			ctx.closePath();
			break;
		}
	}
}

export function renderLayerContent(
	ctx: CanvasRenderingContext2D,
	layer: DrawLayer,
	rasterMap: Map<string, HTMLCanvasElement>,
): void {
	if (!layer.visible || layer.opacity <= 0) return;

	ctx.save();
	ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
	ctx.globalCompositeOperation = layer.blendMode;
	ctx.translate(layer.x, layer.y);
	ctx.rotate((layer.rotation * Math.PI) / 180);
	ctx.scale(layer.scaleX, layer.scaleY);

	if (layer.kind === 'raster') {
		const buffer = rasterMap.get(layer.id);
		if (buffer) {
			ctx.drawImage(buffer, 0, 0);
		}
	} else if (layer.kind === 'shape') {
		drawShapePath(ctx, layer);
		ctx.lineJoin = 'round';
		ctx.lineCap = 'round';
		if (layer.fillEnabled && layer.shapeType !== 'line') {
			ctx.fillStyle = layer.fillColor;
			ctx.fill();
		}
		if (layer.strokeWidth > 0) {
			ctx.strokeStyle = layer.strokeColor;
			ctx.lineWidth = layer.strokeWidth;
			ctx.stroke();
		}
	} else if (layer.kind === 'text') {
		drawTextLayer(ctx, layer);
	}

	ctx.restore();
}

function drawTextLayer(ctx: CanvasRenderingContext2D, layer: DrawTextLayer): void {
	const lines = (layer.text || ' ').split('\n');
	ctx.font = `${layer.fontWeight} ${layer.fontSize}px ${layer.fontFamily}`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.lineJoin = 'round';
	ctx.lineCap = 'round';
	const step = layer.fontSize * 1.15;
	const startY = -((lines.length - 1) * step) / 2;
	for (let i = 0; i < lines.length; i++) {
		const y = startY + i * step;
		if (layer.strokeWidth > 0) {
			ctx.lineWidth = layer.strokeWidth;
			ctx.strokeStyle = layer.strokeColor;
			ctx.strokeText(lines[i], 0, y);
		}
		ctx.fillStyle = layer.color;
		ctx.fillText(lines[i], 0, y);
	}
}

export function composeLayers(
	layers: ReadonlyArray<DrawLayer>,
	rasterMap: Map<string, HTMLCanvasElement>,
	outCanvas: HTMLCanvasElement,
): void {
	const ctx = outCanvas.getContext('2d');
	if (!ctx) return;
	ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);
	for (const layer of layers) {
		renderLayerContent(ctx, layer, rasterMap);
	}
}

export function rasterizeLayerToCanvas(
	layer: DrawLayer,
	rasterMap: Map<string, HTMLCanvasElement>,
): HTMLCanvasElement {
	const c = createLayerCanvas(CANVAS_SIZE);
	const ctx = c.getContext('2d');
	if (ctx) {
		renderLayerContent(ctx, { ...layer, visible: true, opacity: 1, blendMode: 'source-over' }, rasterMap);
	}
	return c;
}

export function strokeLineOnLayer(
	buffer: HTMLCanvasElement,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	options: {
		color: string;
		size: number;
		erase: boolean;
		mirrorX: boolean;
		pixelMode: boolean;
	},
): void {
	const ctx = buffer.getContext('2d');
	if (!ctx) return;

	const drawSeg = (ax: number, ay: number, bx: number, by: number) => {
		ctx.save();
		ctx.globalCompositeOperation = options.erase ? 'destination-out' : 'source-over';
		if (options.pixelMode) {
			const cell = 8; // 32x32 grid on 256x256
			const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 2));
			ctx.fillStyle = options.erase ? '#000000' : options.color;
			const brushCells = Math.max(1, Math.round(options.size / cell));
			const blockSize = brushCells * cell;
			const halfOffset = Math.floor(brushCells / 2) * cell;
			for (let i = 0; i <= steps; i++) {
				const px = ax + ((bx - ax) * i) / steps;
				const py = ay + ((by - ay) * i) / steps;
				const gx = Math.floor(px / cell) * cell - halfOffset;
				const gy = Math.floor(py / cell) * cell - halfOffset;
				ctx.fillRect(gx, gy, blockSize, blockSize);
			}
		} else {
			ctx.strokeStyle = options.erase ? '#000000' : options.color;
			ctx.lineWidth = Math.max(1, options.size);
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			ctx.beginPath();
			ctx.moveTo(ax, ay);
			ctx.lineTo(bx, by);
			ctx.stroke();
		}
		ctx.restore();
	};

	drawSeg(x0, y0, x1, y1);
	if (options.mirrorX) {
		const w = buffer.width;
		drawSeg(w - x0, y0, w - x1, y1);
	}
}

function parseHexRgba(hex: string): [number, number, number, number] {
	const clean = hex.replace('#', '');
	if (clean.length === 3) {
		return [
			parseInt(clean[0] + clean[0], 16) || 0,
			parseInt(clean[1] + clean[1], 16) || 0,
			parseInt(clean[2] + clean[2], 16) || 0,
			255,
		];
	}
	return [
		parseInt(clean.slice(0, 2), 16) || 0,
		parseInt(clean.slice(2, 4), 16) || 0,
		parseInt(clean.slice(4, 6), 16) || 0,
		255,
	];
}

export function floodFillLayer(
	buffer: HTMLCanvasElement,
	startX: number,
	startY: number,
	fillHex: string,
	tolerance = 28,
): boolean {
	const w = buffer.width;
	const h = buffer.height;
	const sx = Math.floor(startX);
	const sy = Math.floor(startY);
	if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;

	const ctx = buffer.getContext('2d');
	if (!ctx) return false;
	const imgData = ctx.getImageData(0, 0, w, h);
	const data = imgData.data;

	const startIdx = (sy * w + sx) * 4;
	const tr = data[startIdx];
	const tg = data[startIdx + 1];
	const tb = data[startIdx + 2];
	const ta = data[startIdx + 3];

	const [fr, fg, fb, fa] = parseHexRgba(fillHex);
	if (tr === fr && tg === fg && tb === fb && ta === fa) return false;

	const visited = new Uint8Array(w * h);
	const matches = (pxIdx: number) => {
		const i = pxIdx * 4;
		return Math.abs(data[i] - tr) <= tolerance
			&& Math.abs(data[i + 1] - tg) <= tolerance
			&& Math.abs(data[i + 2] - tb) <= tolerance
			&& Math.abs(data[i + 3] - ta) <= tolerance;
	};

	const stack: number[] = [sx, sy];
	while (stack.length > 0) {
		const y = stack.pop()!;
		const x = stack.pop()!;
		let lx = x;
		while (lx >= 0 && !visited[y * w + lx] && matches(y * w + lx)) {
			lx--;
		}
		lx++;
		let spanAbove = false;
		let spanBelow = false;
		while (lx < w && !visited[y * w + lx] && matches(y * w + lx)) {
			const idx = y * w + lx;
			visited[idx] = 1;
			const p = idx * 4;
			data[p] = fr;
			data[p + 1] = fg;
			data[p + 2] = fb;
			data[p + 3] = fa;

			if (y > 0) {
				const above = (y - 1) * w + lx;
				const ok = !visited[above] && matches(above);
				if (!spanAbove && ok) {
					stack.push(lx, y - 1);
					spanAbove = true;
				} else if (spanAbove && !ok) {
					spanAbove = false;
				}
			}
			if (y < h - 1) {
				const below = (y + 1) * w + lx;
				const ok = !visited[below] && matches(below);
				if (!spanBelow && ok) {
					stack.push(lx, y + 1);
					spanBelow = true;
				} else if (spanBelow && !ok) {
					spanBelow = false;
				}
			}
			lx++;
		}
	}

	ctx.putImageData(imgData, 0, 0);
	return true;
}

export function getLayerBounds(layer: DrawLayer): { x: number; y: number; w: number; h: number } {
	if (layer.kind === 'shape') {
		const w = layer.width * Math.abs(layer.scaleX);
		const h = Math.max(16, layer.height * Math.abs(layer.scaleY));
		return { x: layer.x - w / 2, y: layer.y - h / 2, w, h };
	}
	if (layer.kind === 'text') {
		const lines = (layer.text || ' ').split('\n');
		const maxChars = Math.max(...lines.map(l => Array.from(l).length), 1);
		const w = Math.max(40, maxChars * layer.fontSize * 0.9 * Math.abs(layer.scaleX));
		const h = Math.max(32, lines.length * layer.fontSize * 1.2 * Math.abs(layer.scaleY));
		return { x: layer.x - w / 2, y: layer.y - h / 2, w, h };
	}
	const w = CANVAS_SIZE * Math.abs(layer.scaleX);
	const h = CANVAS_SIZE * Math.abs(layer.scaleY);
	return { x: layer.x, y: layer.y, w, h };
}

export function pickColorFromCanvas(canvas: HTMLCanvasElement, x: number, y: number): string | null {
	const px = Math.floor(x);
	const py = Math.floor(y);
	if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return null;
	const ctx = canvas.getContext('2d');
	if (!ctx) return null;
	const d = ctx.getImageData(px, py, 1, 1).data;
	if (d[3] === 0) return null;
	const toHex = (n: number) => n.toString(16).padStart(2, '0');
	return `#${toHex(d[0])}${toHex(d[1])}${toHex(d[2])}`;
}

export function serializeLayers(
	layers: ReadonlyArray<DrawLayer>,
	rasterMap: Map<string, HTMLCanvasElement>,
): DrawLayer[] {
	return layers.map(layer => {
		if (layer.kind === 'raster') {
			const c = rasterMap.get(layer.id);
			return {
				...layer,
				imageDataUrl: c ? c.toDataURL('image/png') : layer.imageDataUrl,
			};
		}
		return { ...layer };
	});
}
