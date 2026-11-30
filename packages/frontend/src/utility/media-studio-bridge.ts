/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

const DEFAULT_STUDIO_ORIGIN = 'https://mi-studio.msjp.pro';
const STORAGE_KEY_ORIGIN = 'msjp_studio_origin';
const STORAGE_KEY_AUTO = 'msjp_studio_auto';

export type StudioCompressionLevel = 0 | 1 | 2 | 3;

export interface StudioOptimizeResult {
	file: File;
	beforeBytes: number;
	afterBytes: number;
	metadataStripped: boolean;
	removedTagsCount: number;
	summary: string;
}

type StudioReadyPayload = {
	jspiSupported: boolean;
	crossOriginIsolated: boolean;
	version: string;
};

type StudioProgressPayload = {
	requestId: string;
	stage: string;
	percent: number | null;
	message: string;
};

type StudioResultPayload = {
	requestId: string;
	name: string;
	type: string;
	buffer: ArrayBuffer;
	beforeBytes: number;
	afterBytes: number;
	metadataStripped: boolean;
	removedTagsCount: number;
	summary: string;
};

export function getStudioOrigin(): string {
	try {
		const saved = localStorage.getItem(STORAGE_KEY_ORIGIN);
		if (saved && /^https?:\/\/.+/.test(saved)) return saved.replace(/\/+$/, '');
	} catch {}
	return DEFAULT_STUDIO_ORIGIN;
}

export function isStudioSupported(): boolean {
	if (typeof window === 'undefined' || typeof WebAssembly !== 'object') return false;
	const wasm = WebAssembly as unknown as { Suspending?: unknown; promising?: unknown };
	return typeof wasm.Suspending === 'function' && typeof wasm.promising === 'function';
}

export function isStudioAutoEnabled(): boolean {
	try {
		const val = localStorage.getItem(STORAGE_KEY_AUTO);
		if (val === '0' || val === 'false') return false;
	} catch {}
	return true;
}

export function setStudioAutoEnabled(enabled: boolean): void {
	try {
		localStorage.setItem(STORAGE_KEY_AUTO, enabled ? '1' : '0');
	} catch {}
}

export function isStudioSupportedMediaType(file: File): boolean {
	const mime = (file.type || '').toLowerCase();
	const name = file.name.toLowerCase();
	if (
		mime === 'image/jpeg' ||
		mime === 'image/png' ||
		mime === 'image/webp' ||
		mime === 'image/gif' ||
		mime === 'image/heic' ||
		mime === 'image/heif' ||
		mime === 'image/avif' ||
		mime === 'image/bmp' ||
		mime === 'image/tiff' ||
		/\.(jpe?g|png|webp|gif|heic|heif|avif|bmp|tiff?)$/.test(name)
	) {
		return true;
	}
	if (
		mime === 'video/mp4' ||
		mime === 'video/quicktime' ||
		mime === 'video/x-matroska' ||
		mime === 'video/webm' ||
		mime === 'video/x-msvideo' ||
		/\.(mp4|mov|mkv|webm|avi|m4v)$/.test(name)
	) {
		return true;
	}
	return false;
}

interface HeadlessBridgeState {
	origin: string;
	iframe: HTMLIFrameElement;
	readyPromise: Promise<StudioReadyPayload>;
}

let headlessBridge: HeadlessBridgeState | null = null;
let reqSeq = 0;

function destroyHeadlessBridge(): void {
	if (!headlessBridge) return;
	headlessBridge.iframe.remove();
	headlessBridge = null;
}

function getHeadlessBridge(): HeadlessBridgeState {
	const origin = getStudioOrigin();
	if (headlessBridge && headlessBridge.origin === origin && headlessBridge.iframe.isConnected) {
		return headlessBridge;
	}
	destroyHeadlessBridge();

	const iframe = window.document.createElement('iframe');
	iframe.src = `${origin}/embed.html?headless=1`;
	iframe.style.display = 'none';
	iframe.style.width = '0';
	iframe.style.height = '0';
	iframe.style.border = '0';
	iframe.setAttribute('aria-hidden', 'true');

	const readyPromise = new Promise<StudioReadyPayload>((resolve, reject) => {
		const timer = window.setTimeout(() => {
			window.removeEventListener('message', onMsg);
			destroyHeadlessBridge();
			reject(new Error('msjp-studio headless iframe timed out'));
		}, 12000);

		function onMsg(ev: MessageEvent) {
			if (ev.origin !== origin) return;
			const data = ev.data as { type?: string; payload?: StudioReadyPayload } | undefined;
			if (data?.type !== 'studio:ready' || !data.payload) return;
			window.clearTimeout(timer);
			window.removeEventListener('message', onMsg);
			if (!data.payload.jspiSupported) {
				destroyHeadlessBridge();
				reject(new Error('msjp-studio reported JSPI unsupported'));
				return;
			}
			resolve(data.payload);
		}

		window.addEventListener('message', onMsg);
	});

	window.document.body.appendChild(iframe);
	headlessBridge = { origin, iframe, readyPromise };
	return headlessBridge;
}

export async function autoOptimizeWithStudio(
	file: File,
	options: {
		compressionLevel: StudioCompressionLevel;
		stripMetadata?: boolean;
		onProgress?: (progress: number | null) => void;
		signal?: AbortSignal;
	},
): Promise<StudioOptimizeResult> {
	if (options.signal?.aborted) {
		throw new DOMException('Aborted', 'AbortError');
	}

	const bridge = getHeadlessBridge();
	await bridge.readyPromise;

	if (options.signal?.aborted) {
		throw new DOMException('Aborted', 'AbortError');
	}

	const win = bridge.iframe.contentWindow;
	if (!win) {
		destroyHeadlessBridge();
		throw new Error('msjp-studio iframe window unavailable');
	}

	const requestId = `ms_${++reqSeq}_${Date.now().toString(36)}`;
	const buffer = await file.arrayBuffer();

	if (options.signal?.aborted) {
		throw new DOMException('Aborted', 'AbortError');
	}

	return new Promise<StudioOptimizeResult>((resolve, reject) => {
		const cleanup = () => {
			window.removeEventListener('message', onMsg);
			options.signal?.removeEventListener('abort', onAbort);
		};

		const onAbort = () => {
			win.postMessage({ type: 'studio:abort', payload: { requestId } }, bridge.origin);
			cleanup();
			reject(new DOMException('Aborted', 'AbortError'));
		};

		const onMsg = (ev: MessageEvent) => {
			if (ev.origin !== bridge.origin) return;
			const msg = ev.data as { type?: string; payload?: unknown } | undefined;
			if (!msg || typeof msg !== 'object') return;

			if (msg.type === 'studio:auto-optimize-progress') {
				const p = msg.payload as StudioProgressPayload;
				if (p?.requestId !== requestId) return;
				options.onProgress?.(p.percent != null ? p.percent / 100 : null);
			} else if (msg.type === 'studio:auto-optimize-result') {
				const r = msg.payload as StudioResultPayload;
				if (r?.requestId !== requestId) return;
				cleanup();
				const outFile = new File([r.buffer], r.name, { type: r.type });
				resolve({
					file: outFile,
					beforeBytes: r.beforeBytes,
					afterBytes: r.afterBytes,
					metadataStripped: r.metadataStripped,
					removedTagsCount: r.removedTagsCount,
					summary: r.summary,
				});
			} else if (msg.type === 'studio:error') {
				const e = msg.payload as { requestId?: string; message?: string };
				if (e?.requestId !== requestId) return;
				cleanup();
				reject(new Error(e.message || 'msjp-studio error'));
			}
		};

		window.addEventListener('message', onMsg);
		options.signal?.addEventListener('abort', onAbort, { once: true });

		win.postMessage(
			{
				type: 'studio:auto-optimize',
				payload: {
					requestId,
					name: file.name,
					type: file.type,
					buffer,
					compressionLevel: options.compressionLevel,
					stripMetadata: options.stripMetadata ?? true,
				},
			},
			bridge.origin,
			[buffer],
		);
	});
}
