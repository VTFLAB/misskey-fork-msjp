/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

export type EmojiMakerMode = 'text' | 'image' | 'parts' | 'draw';
export type ExportFormat = 'png' | 'webp' | 'apng' | 'gif';
export type ExportSize = 128 | 256;

export type AnimationType =
	| 'none'
	| 'bounce'
	| 'jump'
	| 'shake'
	| 'vibrate'
	| 'spin'
	| 'spin-reverse'
	| 'wobble'
	| 'pulse'
	| 'jelly'
	| 'slide-left'
	| 'slide-up'
	| 'rainbow'
	| 'blink'
	| 'wave'
	| 'flip-x'
	| 'pop';

export interface EffectConfig {
	outlineEnabled: boolean;
	outlineColor: string;
	outlineWidth: number;
	shadowEnabled: boolean;
	shadowColor: string;
	shadowBlur: number;
	speedlinesEnabled: boolean;
	speedlinesColor: string;
	sparkleEnabled: boolean;
	sparkleColor: string;
	neonEnabled: boolean;
	neonColor: string;
	glitchEnabled: boolean;
	pixelateLevel: number;
	colorFilter: 'none' | 'mono' | 'sepia';
	hueShift: number;
}

export interface AnimationConfig {
	type: AnimationType;
	frames: number;
	fps: number;
	intensity: number;
	background: 'transparent' | 'solid';
	backgroundColor: string;
}

export interface TextConfig {
	text: string;
	fontFamily: string;
	fontWeight: 'normal' | 'bold' | '900';
	italic: boolean;
	fitMode: 'megamoji' | 'contain';
	align: 'left' | 'center' | 'right';
	vertical: boolean;
	lineHeight: number;
	letterSpacing: number;
	fillType: 'solid' | 'gradient' | 'rainbow';
	fillColor: string;
	fillColor2: string;
	gradientAngle: number;
	strokeWidth: number;
	strokeColor: string;
	stroke2Width: number;
	stroke2Color: string;
	shadowEnabled: boolean;
	shadowColor: string;
	shadowOffsetX: number;
	shadowOffsetY: number;
	shadowBlur: number;
	bgType: 'transparent' | 'solid' | 'rounded';
	bgColor: string;
	padding: number;
}

export interface ImageConfig {
	dataUrl: string | null;
	fit: 'contain' | 'cover' | 'stretch';
	scale: number;
	offsetX: number;
	offsetY: number;
	rotation: number;
	flipX: boolean;
	flipY: boolean;
	chromaKeyEnabled: boolean;
	chromaKeyColor: string;
	chromaKeyTolerance: number;
	chromaKeyFeather: number;
	autoTrim: boolean;
	brightness: number;
	contrast: number;
	saturate: number;
	hue: number;
	overlayText: string;
	overlayTextColor: string;
	overlayTextStroke: string;
	overlayTextPos: 'bottom' | 'top' | 'center';
}

export type PartCategory =
	| 'base'
	| 'eyes'
	| 'mouth'
	| 'brows'
	| 'cheeks_fx'
	| 'accessories'
	| 'text';

export interface PartInstance {
	id: string;
	partId: string;
	category: PartCategory;
	x: number;
	y: number;
	scaleX: number;
	scaleY: number;
	rotation: number;
	flipX: boolean;
	color: string;
	secondaryColor: string;
	strokeColor: string;
	text?: string;
	visible: boolean;
}

export type BlendMode = 'source-over' | 'multiply' | 'screen' | 'overlay';
export type ShapeType = 'rect' | 'roundRect' | 'ellipse' | 'line' | 'star' | 'heart' | 'bubble';

export interface DrawLayerBase {
	id: string;
	name: string;
	visible: boolean;
	locked: boolean;
	opacity: number;
	blendMode: BlendMode;
	x: number;
	y: number;
	scaleX: number;
	scaleY: number;
	rotation: number;
}

export interface DrawRasterLayer extends DrawLayerBase {
	kind: 'raster';
	imageDataUrl: string | null;
}

export interface DrawShapeLayer extends DrawLayerBase {
	kind: 'shape';
	shapeType: ShapeType;
	width: number;
	height: number;
	fillColor: string;
	fillEnabled: boolean;
	strokeColor: string;
	strokeWidth: number;
}

export interface DrawTextLayer extends DrawLayerBase {
	kind: 'text';
	text: string;
	fontFamily: string;
	fontSize: number;
	fontWeight: 'normal' | 'bold' | '900';
	color: string;
	strokeColor: string;
	strokeWidth: number;
}

export type DrawLayer = DrawRasterLayer | DrawShapeLayer | DrawTextLayer;

export type DrawTool =
	| 'select'
	| 'brush'
	| 'eraser'
	| 'fill'
	| 'shape'
	| 'text'
	| 'eyedropper';

export interface SavedEmojiProject {
	id: string;
	name: string;
	updatedAt: number;
	mode: EmojiMakerMode;
	thumbnailDataUrl: string;
	textConfig?: TextConfig;
	imageConfig?: ImageConfig;
	parts?: PartInstance[];
	layers?: DrawLayer[];
	animation: AnimationConfig;
	effects: EffectConfig;
	exportSize: ExportSize;
	exportFormat?: ExportFormat;
}

export function createDefaultEffects(): EffectConfig {
	return {
		outlineEnabled: false,
		outlineColor: '#ffffff',
		outlineWidth: 6,
		shadowEnabled: false,
		shadowColor: '#000000',
		shadowBlur: 10,
		speedlinesEnabled: false,
		speedlinesColor: '#ff3b30',
		sparkleEnabled: false,
		sparkleColor: '#ffd60a',
		neonEnabled: false,
		neonColor: '#00e5ff',
		glitchEnabled: false,
		pixelateLevel: 0,
		colorFilter: 'none',
		hueShift: 0,
	};
}

export function createDefaultAnimation(): AnimationConfig {
	return {
		type: 'none',
		frames: 12,
		fps: 12,
		intensity: 1,
		background: 'transparent',
		backgroundColor: '#ffffff',
	};
}

export function createDefaultTextConfig(): TextConfig {
	return {
		text: '草',
		fontFamily: 'sans-serif',
		fontWeight: '900',
		italic: false,
		fitMode: 'megamoji',
		align: 'center',
		vertical: false,
		lineHeight: 1.05,
		letterSpacing: 0,
		fillType: 'solid',
		fillColor: '#ff4d4f',
		fillColor2: '#ff9f1c',
		gradientAngle: 90,
		strokeWidth: 10,
		strokeColor: '#ffffff',
		stroke2Width: 0,
		stroke2Color: '#000000',
		shadowEnabled: false,
		shadowColor: '#000000',
		shadowOffsetX: 4,
		shadowOffsetY: 6,
		shadowBlur: 6,
		bgType: 'transparent',
		bgColor: '#1f2937',
		padding: 16,
	};
}

export function createDefaultImageConfig(): ImageConfig {
	return {
		dataUrl: null,
		fit: 'contain',
		scale: 1,
		offsetX: 0,
		offsetY: 0,
		rotation: 0,
		flipX: false,
		flipY: false,
		chromaKeyEnabled: false,
		chromaKeyColor: '#ffffff',
		chromaKeyTolerance: 35,
		chromaKeyFeather: 12,
		autoTrim: false,
		brightness: 100,
		contrast: 100,
		saturate: 100,
		hue: 0,
		overlayText: '',
		overlayTextColor: '#ffffff',
		overlayTextStroke: '#000000',
		overlayTextPos: 'bottom',
	};
}
