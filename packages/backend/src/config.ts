/*
 * SPDX-FileCopyrightText: syuilo and misskey-project
 * SPDX-License-Identifier: AGPL-3.0-only
 */

import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { load as loadYaml } from 'js-yaml';
import { type FastifyServerOptions } from 'fastify';
import type * as Sentry from '@sentry/node';
import type * as SentryVue from '@sentry/vue';
import type { RedisOptions as IoRedisRedisOptions } from 'ioredis';
import type { RedisOptions as BullMqRedisOptions } from 'bullmq';
import type { AccessLogConfiguration, LogFormat, LogLevelSetting } from './logging/types.js';

type RedisOptionsRequiredFields = {
	host: string;
	port: number;
	family?: number;
	pass: string;
	db?: number;
	prefix?: string;
};
type RedisOptionsSource = Partial<IoRedisRedisOptions & BullMqRedisOptions> & RedisOptionsRequiredFields;
type RedisOptionsResolved = IoRedisRedisOptions & BullMqRedisOptions & RedisOptionsRequiredFields;

type SentryBackendConfig = {
	options: Partial<Sentry.NodeOptions>;
	enableNodeProfiling: boolean;
	disabledIntegrations?: string[];
};

/**
 * 設定ファイルの型
 */
// bsky-fork 独自: signupIpBlocklist の既定の一覧 (X4BNet/lists_vpn、MIT)
export const SIGNUP_IP_BLOCKLIST_DEFAULT_SOURCES = [
	'https://raw.githubusercontent.com/X4BNet/lists_vpn/main/output/datacenter/ipv4.txt',
	'https://raw.githubusercontent.com/X4BNet/lists_vpn/main/output/datacenter/ipv6.txt',
];

type Source = {
	url?: string;
	port?: number;
	socket?: string;
	trustProxy?: FastifyServerOptions['trustProxy'];
	chmodSocket?: string;
	enableIpRateLimit?: boolean;
	disableHsts?: boolean;
	db: {
		host: string;
		port: number;
		db?: string;
		user?: string;
		pass?: string;
		disableCache?: boolean;
		extra?: { [x: string]: string };
	};
	dbReplications?: boolean;
	dbSlaves?: {
		host: string;
		port: number;
		db: string;
		user: string;
		pass: string;
	}[];
	redis: RedisOptionsSource;
	redisForPubsub?: RedisOptionsSource;
	redisForJobQueue?: RedisOptionsSource;
	redisForTimelines?: RedisOptionsSource;
	redisForReactions?: RedisOptionsSource;
	fulltextSearch?: {
		provider?: FulltextSearchProvider;
	};
	meilisearch?: {
		host: string;
		port: string;
		apiKey: string;
		ssl?: boolean;
		index: string;
		scope?: 'local' | 'global' | string[];
	};
	sentryForBackend?: SentryBackendConfig;
	sentryForFrontend?: {
		options: Partial<SentryVue.BrowserOptions> & { dsn: string };
		vueIntegration?: SentryVue.VueIntegrationOptions | null;
		browserTracingIntegration?: Parameters<typeof SentryVue.browserTracingIntegration>[0] | null;
		replayIntegration?: Parameters<typeof SentryVue.replayIntegration>[0] | null;
	};

	publishTarballInsteadOfProvideRepositoryUrl?: boolean;

	setupPassword?: string;

	proxy?: string;
	proxySmtp?: string;
	proxyBypassHosts?: string[];

	allowedPrivateNetworks?: string[];

	// bsky-fork 独自: LAN 内クライアント (ローカル LLM / MCP 等) からの
	// update-info 認証不要投稿 (update-info/create-local) を許可する送信元 IP/CIDR。
	// 未設定なら機能オフ (常に拒否)。
	updateInfoLocalPost?: {
		allowedIps?: string[];
		// 設定すると、リクエストヘッダー x-misskey-local-token が同じ値であることも要求する
		// (共有シークレット)。未設定なら allowedIps のみで判定する。
		token?: string;
	};

	// bsky-fork 独自: msjp/learning-opt-outs を呼べるユーザー ID (学習する bot のアカウント)。
	// 未設定なら誰も呼べない。
	learningOptOutReaders?: string[];

	// bsky-fork 独自: 新規登録の送信元 IP をデータセンター / VPN の一覧と照合して拒否する。
	// 既定は有効 (X4BNet/lists_vpn の datacenter 一覧を 24 時間ごとに取得)。
	// enabled: false で止める。sources で一覧の URL を差し替え、denyCidrs / allowCidrs で手で加減する。
	signupIpBlocklist?: {
		enabled?: boolean;
		sources?: string[];
		refreshIntervalHours?: number;
		// 取得した一覧の有効な行がこれより少なければ壊れた応答とみなして捨てる (既定 1000。小さな自作一覧に差し替えるときは下げる)
		minEntries?: number;
		denyCidrs?: string[];
		allowCidrs?: string[];
		// User-Agent がどれかに当たる登録を拒否する (正規表現の文字列)。既定は空で判定しない
		denyUserAgents?: string[];
	};

	// bsky-fork 独自: msjp/bot/* の endpoint を呼べるユーザー ID (キャラクター bot のアカウント)。
	// 未設定なら誰も呼べない。
	msjpBotUserIds?: string[];

	// bsky-fork 独自: 社会性フィルター。本人が設定で有効にしたユーザーの投稿を Claude API で判定し、
	// 他人への攻撃や暴言を含むものは本文を「にゃーん（社会性フィルター）」に置き換える。
	// anthropicApiKey が無ければ機能オフ (設定画面にも出さない)。
	socialFilter?: {
		anthropicApiKey?: string;
		// 既定 claude-haiku-5-5
		model?: string;
		// 判定を待つ上限 (ミリ秒、既定 8000)。超えたら判定せずにそのまま投稿する
		timeoutMs?: number;
		// サーバー全体で 1 日 (UTC) に判定する件数の上限 (既定 3000)。超えたら判定せずにそのまま投稿する
		dailyLimit?: number;
	};

	maxFileSize?: number;

	clusterLimit?: number;
	threadPoolSize?: number;

	id: string;

	outgoingAddress?: string;
	outgoingAddressFamily?: 'ipv4' | 'ipv6' | 'dual';

	deliverJobConcurrency?: number;
	inboxJobConcurrency?: number;
	relationshipJobConcurrency?: number;
	deliverJobPerSec?: number;
	inboxJobPerSec?: number;
	relationshipJobPerSec?: number;
	deliverJobMaxAttempts?: number;
	inboxJobMaxAttempts?: number;

	mediaProxy?: string;
	videoThumbnailGenerator?: string;

	perChannelMaxNoteCacheCount?: number;
	perUserNotificationsMaxCount?: number;
	deactivateAntennaThreshold?: number;
	pidFile: string;

	twitch?: {
		clientId?: string;
		clientSecret?: string;
	};

	twitchTranslation?: {
		url?: string;
		timeout?: number;
	};

	ome?: {
		apiUrl?: string;
		apiToken?: string;
		signedPolicySecret?: string;
		publicWhipUrl?: string;
		vhost?: string;
		app?: string;
		maxVideoBitrate?: number;
		maxAudioBitrate?: number;
		admissionSecret?: string;
		recordingsDir?: string;
	};

	google?: {
		clientId?: string;
		clientSecret?: string;
	};

	remoteGuestLogin?: {
		allowedHosts?: string[];
	};

	logging?: {
		format?: LogFormat;
		level?: LogLevelSetting;
		domains?: Record<string, LogLevelSetting> | null;
		access?: AccessLogConfiguration;
		sql?: {
			disableQueryTruncation?: boolean,
			enableQueryParamLogging?: boolean,
		}
	}
};

export type Config = {
	url: string;
	port: number;
	socket: string | undefined;
	trustProxy: NonNullable<FastifyServerOptions['trustProxy']>;
	chmodSocket: string | undefined;
	enableIpRateLimit: boolean;
	disableHsts: boolean | undefined;
	db: {
		host: string;
		port: number;
		db: string;
		user: string;
		pass: string;
		disableCache?: boolean;
		extra?: { [x: string]: string };
	};
	dbReplications: boolean | undefined;
	dbSlaves: {
		host: string;
		port: number;
		db: string;
		user: string;
		pass: string;
	}[] | undefined;
	fulltextSearch?: {
		provider?: FulltextSearchProvider;
	};
	meilisearch: {
		host: string;
		port: string;
		apiKey: string;
		ssl?: boolean;
		index: string;
		scope?: 'local' | 'global' | string[];
	} | undefined;
	proxy: string | undefined;
	proxySmtp: string | undefined;
	proxyBypassHosts: string[] | undefined;
	allowedPrivateNetworks: string[] | undefined;
	updateInfoLocalPost: { allowedIps: string[]; token?: string } | undefined;
	learningOptOutReaders: string[];
	msjpBotUserIds: string[];
	signupIpBlocklist: { enabled: boolean; sources: string[]; refreshIntervalHours: number; minEntries: number; denyCidrs: string[]; allowCidrs: string[]; denyUserAgents: string[] };
	socialFilter: { apiKey: string; model: string; timeoutMs: number; dailyLimit: number } | undefined;
	maxFileSize: number;
	clusterLimit: number | undefined;
	threadPoolSize: number;
	id: string;
	outgoingAddress: string | undefined;
	outgoingAddressFamily: 'ipv4' | 'ipv6' | 'dual' | undefined;
	deliverJobConcurrency: number | undefined;
	inboxJobConcurrency: number | undefined;
	relationshipJobConcurrency: number | undefined;
	deliverJobPerSec: number | undefined;
	inboxJobPerSec: number | undefined;
	relationshipJobPerSec: number | undefined;
	deliverJobMaxAttempts: number | undefined;
	inboxJobMaxAttempts: number | undefined;
	logging?: {
		format?: LogFormat;
		level?: LogLevelSetting;
		domains?: Record<string, LogLevelSetting> | null;
		access?: AccessLogConfiguration;
		sql?: {
			disableQueryTruncation?: boolean,
			enableQueryParamLogging?: boolean,
		}
	}

	version: string;
	publishTarballInsteadOfProvideRepositoryUrl: boolean;
	setupPassword: string | undefined;
	host: string;
	hostname: string;
	scheme: string;
	wsScheme: string;
	apiUrl: string;
	wsUrl: string;
	authUrl: string;
	driveUrl: string;
	userAgent: string;
	frontendManifestExists: boolean;
	frontendEmbedManifestExists: boolean;
	rootDir: string;
	mediaProxy: string;
	externalMediaProxyEnabled: boolean;
	videoThumbnailGenerator: string | null;
	redis: RedisOptionsResolved;
	redisForPubsub: RedisOptionsResolved;
	redisForJobQueue: RedisOptionsResolved;
	redisForTimelines: RedisOptionsResolved;
	redisForReactions: RedisOptionsResolved;
	sentryForBackend: SentryBackendConfig | undefined;
	sentryForFrontend: {
		options: Partial<SentryVue.BrowserOptions> & { dsn: string };
		vueIntegration?: SentryVue.VueIntegrationOptions | null;
		browserTracingIntegration?: Parameters<typeof SentryVue.browserTracingIntegration>[0] | null;
		replayIntegration?: Parameters<typeof SentryVue.replayIntegration>[0] | null;
	} | undefined;
	perChannelMaxNoteCacheCount: number;
	perUserNotificationsMaxCount: number;
	deactivateAntennaThreshold: number;
	pidFile: string;

	// Twitch 連携 (fork 独自)。未設定なら機能全体が無効。
	twitch: {
		clientId: string;
		clientSecret: string;
	} | undefined;

	// Twitch 配信コメント翻訳 (fork 独自)。LibreTranslate互換 (LTEngine) サーバーの URL。未設定なら機能全体が無効。
	twitchTranslation: {
		url: string;
		timeout: number;
	} | undefined;

	// OvenMediaEngine (OME) 連携 (fork 独自)。未設定なら機能全体が無効。
	ome: {
		apiUrl: string;
		apiToken: string;
		signedPolicySecret: string;
		publicWhipUrl: string;
		vhost: string;
		app: string;
		maxVideoBitrate: number;
		maxAudioBitrate: number;
		admissionSecret?: string;
		// backend から見えるローカルの OME 録画ファイルディレクトリ (NFS mount 等)。未設定なら配信アーカイブ機能が無効。
		recordingsDir?: string;
	} | undefined;

	// Google Drive 配信アーカイブ連携 (fork 独自)。未設定なら機能全体が無効。
	google: {
		clientId: string;
		clientSecret: string;
	} | undefined;

	// リモートMisskeyインスタンスのユーザー向けゲストログイン (fork 独自)。
	// allowedHosts が空/未設定なら機能全体が無効。事前精査済みホストのみを想定した固定リスト運用。
	remoteGuestLogin: {
		allowedHosts: string[];
	} | undefined;
};

export type FulltextSearchProvider = 'sqlLike' | 'sqlPgroonga' | 'meilisearch';

const _filename = fileURLToPath(import.meta.url);
const _dirname = dirname(_filename);

/** Path of repository root directory */
let rootDir = _dirname;
// 見つかるまで上に遡る
while (!fs.existsSync(resolve(rootDir, 'packages'))) {
	const parentDir = dirname(rootDir);
	if (parentDir === rootDir) {
		throw new Error('Cannot find root directory');
	}
	rootDir = parentDir;
}

/** Path of configuration directory */
const configDir = resolve(rootDir, '.config');
/** Path of built directory */
const projectBuiltDir = resolve(rootDir, 'built');

/**
 * Path of configuration file
 */
export const path = process.env.MISSKEY_CONFIG_YML
	? resolve(configDir, process.env.MISSKEY_CONFIG_YML)
	: process.env.NODE_ENV === 'test'
		? resolve(configDir, 'test.yml')
		: resolve(configDir, 'default.yml');

export function loadConfig(): Config {
	const meta = JSON.parse(fs.readFileSync(resolve(projectBuiltDir, 'meta.json'), 'utf-8'));

	const frontendManifestExists = fs.existsSync(resolve(projectBuiltDir, '_frontend_vite_/manifest.json'));
	const frontendEmbedManifestExists = fs.existsSync(resolve(projectBuiltDir, '_frontend_embed_vite_/manifest.json'));

	const config = loadYaml(fs.readFileSync(path, 'utf-8')) as Source;

	const url = tryCreateUrl(config.url ?? process.env.MISSKEY_URL ?? '');
	const version = meta.version;
	const host = url.host;
	const hostname = url.hostname;
	const scheme = url.protocol.replace(/:$/, '');
	const wsScheme = scheme.replace('http', 'ws');

	const dbDb = config.db.db ?? process.env.DATABASE_DB ?? '';
	const dbUser = config.db.user ?? process.env.DATABASE_USER ?? '';
	const dbPass = config.db.pass ?? process.env.DATABASE_PASSWORD ?? '';

	const externalMediaProxy = config.mediaProxy ?
		config.mediaProxy.endsWith('/') ? config.mediaProxy.substring(0, config.mediaProxy.length - 1) : config.mediaProxy
		: null;
	const internalMediaProxy = `${scheme}://${host}/proxy`;
	const redis = convertRedisOptions(config.redis, host);

	return {
		version,
		publishTarballInsteadOfProvideRepositoryUrl: !!config.publishTarballInsteadOfProvideRepositoryUrl,
		setupPassword: config.setupPassword,
		url: url.origin,
		port: config.port ?? parseInt(process.env.PORT ?? '', 10),
		socket: config.socket,
		trustProxy: config.trustProxy ?? [
			'10.0.0.0/8',
			'172.16.0.0/12',
			'192.168.0.0/16',
			'127.0.0.1/32',
			'::1/128',
			'fc00::/7',
		],
		chmodSocket: config.chmodSocket,
		disableHsts: config.disableHsts,
		enableIpRateLimit: config.enableIpRateLimit ?? true,
		host,
		hostname,
		scheme,
		wsScheme,
		wsUrl: `${wsScheme}://${host}`,
		apiUrl: `${scheme}://${host}/api`,
		authUrl: `${scheme}://${host}/auth`,
		driveUrl: `${scheme}://${host}/files`,
		db: { ...config.db, db: dbDb, user: dbUser, pass: dbPass },
		dbReplications: config.dbReplications,
		dbSlaves: config.dbSlaves,
		fulltextSearch: config.fulltextSearch,
		meilisearch: config.meilisearch,
		redis,
		redisForPubsub: config.redisForPubsub ? convertRedisOptions(config.redisForPubsub, host) : redis,
		redisForJobQueue: config.redisForJobQueue ? convertRedisOptions(config.redisForJobQueue, host) : redis,
		redisForTimelines: config.redisForTimelines ? convertRedisOptions(config.redisForTimelines, host) : redis,
		redisForReactions: config.redisForReactions ? convertRedisOptions(config.redisForReactions, host) : redis,
		sentryForBackend: config.sentryForBackend,
		sentryForFrontend: config.sentryForFrontend,
		id: config.id,
		proxy: config.proxy,
		proxySmtp: config.proxySmtp,
		proxyBypassHosts: config.proxyBypassHosts,
		allowedPrivateNetworks: config.allowedPrivateNetworks,
		updateInfoLocalPost: config.updateInfoLocalPost?.allowedIps != null && config.updateInfoLocalPost.allowedIps.length > 0
			? { allowedIps: config.updateInfoLocalPost.allowedIps, token: config.updateInfoLocalPost.token != null && config.updateInfoLocalPost.token !== '' ? config.updateInfoLocalPost.token : undefined }
			: undefined,
		learningOptOutReaders: Array.isArray(config.learningOptOutReaders) ? config.learningOptOutReaders.filter((v): v is string => typeof v === 'string') : [],
		msjpBotUserIds: Array.isArray(config.msjpBotUserIds) ? config.msjpBotUserIds.filter((v): v is string => typeof v === 'string') : [],
		signupIpBlocklist: {
			enabled: config.signupIpBlocklist?.enabled ?? true,
			sources: Array.isArray(config.signupIpBlocklist?.sources) && config.signupIpBlocklist.sources.length > 0
				? config.signupIpBlocklist.sources.filter((v): v is string => typeof v === 'string')
				: [...SIGNUP_IP_BLOCKLIST_DEFAULT_SOURCES],
			refreshIntervalHours: typeof config.signupIpBlocklist?.refreshIntervalHours === 'number' && config.signupIpBlocklist.refreshIntervalHours > 0
				? config.signupIpBlocklist.refreshIntervalHours
				: 24,
			minEntries: typeof config.signupIpBlocklist?.minEntries === 'number' && config.signupIpBlocklist.minEntries >= 0
				? config.signupIpBlocklist.minEntries
				: 1000,
			denyCidrs: Array.isArray(config.signupIpBlocklist?.denyCidrs) ? config.signupIpBlocklist.denyCidrs.filter((v): v is string => typeof v === 'string') : [],
			allowCidrs: Array.isArray(config.signupIpBlocklist?.allowCidrs) ? config.signupIpBlocklist.allowCidrs.filter((v): v is string => typeof v === 'string') : [],
			denyUserAgents: Array.isArray(config.signupIpBlocklist?.denyUserAgents) ? config.signupIpBlocklist.denyUserAgents.filter((v): v is string => typeof v === 'string') : [],
		},
		// 置換されずに残ったテンプレートの印 (__NAME__) はキーとみなさない
		socialFilter: typeof config.socialFilter?.anthropicApiKey === 'string' && config.socialFilter.anthropicApiKey !== '' && !/^__[A-Z0-9_]+__$/.test(config.socialFilter.anthropicApiKey)
			? {
				apiKey: config.socialFilter.anthropicApiKey,
				model: typeof config.socialFilter.model === 'string' && config.socialFilter.model !== '' ? config.socialFilter.model : 'claude-haiku-5-5',
				timeoutMs: typeof config.socialFilter.timeoutMs === 'number' && config.socialFilter.timeoutMs > 0 ? config.socialFilter.timeoutMs : 8000,
				dailyLimit: typeof config.socialFilter.dailyLimit === 'number' && config.socialFilter.dailyLimit >= 0 ? config.socialFilter.dailyLimit : 3000,
			}
			: undefined,
		maxFileSize: config.maxFileSize ?? 262144000,
		clusterLimit: config.clusterLimit,
		threadPoolSize: config.threadPoolSize ?? 1,
		outgoingAddress: config.outgoingAddress,
		outgoingAddressFamily: config.outgoingAddressFamily,
		deliverJobConcurrency: validateJobConcurrency('deliverJobConcurrency', config.deliverJobConcurrency),
		inboxJobConcurrency: validateJobConcurrency('inboxJobConcurrency', config.inboxJobConcurrency),
		relationshipJobConcurrency: validateJobConcurrency('relationshipJobConcurrency', config.relationshipJobConcurrency),
		deliverJobPerSec: config.deliverJobPerSec,
		inboxJobPerSec: config.inboxJobPerSec,
		relationshipJobPerSec: config.relationshipJobPerSec,
		deliverJobMaxAttempts: config.deliverJobMaxAttempts,
		inboxJobMaxAttempts: config.inboxJobMaxAttempts,
		mediaProxy: externalMediaProxy ?? internalMediaProxy,
		externalMediaProxyEnabled: externalMediaProxy !== null && externalMediaProxy !== internalMediaProxy,
		videoThumbnailGenerator: config.videoThumbnailGenerator ?
			config.videoThumbnailGenerator.endsWith('/') ? config.videoThumbnailGenerator.substring(0, config.videoThumbnailGenerator.length - 1) : config.videoThumbnailGenerator
			: null,
		userAgent: `Misskey/${version} (${config.url})`,
		frontendManifestExists: frontendManifestExists,
		frontendEmbedManifestExists: frontendEmbedManifestExists,
		rootDir,
		perChannelMaxNoteCacheCount: config.perChannelMaxNoteCacheCount ?? 1000,
		perUserNotificationsMaxCount: config.perUserNotificationsMaxCount ?? 500,
		deactivateAntennaThreshold: config.deactivateAntennaThreshold ?? (1000 * 60 * 60 * 24 * 7),
		pidFile: config.pidFile,
		logging: config.logging,
		twitch: (config.twitch?.clientId && config.twitch.clientSecret) ? {
			clientId: config.twitch.clientId,
			clientSecret: config.twitch.clientSecret,
		} : undefined,
		twitchTranslation: config.twitchTranslation?.url ? {
			url: config.twitchTranslation.url,
			timeout: config.twitchTranslation.timeout ?? 8000,
		} : undefined,
		ome: (config.ome?.apiUrl && config.ome.apiToken && config.ome.signedPolicySecret && config.ome.publicWhipUrl) ? {
			apiUrl: config.ome.apiUrl,
			apiToken: config.ome.apiToken,
			signedPolicySecret: config.ome.signedPolicySecret,
			publicWhipUrl: config.ome.publicWhipUrl,
			vhost: config.ome.vhost ?? 'default',
			app: config.ome.app ?? 'live',
			maxVideoBitrate: config.ome.maxVideoBitrate ?? 3000,
			maxAudioBitrate: config.ome.maxAudioBitrate ?? 128,
			...(config.ome.admissionSecret ? { admissionSecret: config.ome.admissionSecret } : {}),
			...(config.ome.recordingsDir ? { recordingsDir: config.ome.recordingsDir } : {}),
		} : undefined,
		google: (config.google?.clientId && config.google.clientSecret) ? {
			clientId: config.google.clientId,
			clientSecret: config.google.clientSecret,
		} : undefined,
		remoteGuestLogin: (config.remoteGuestLogin?.allowedHosts && config.remoteGuestLogin.allowedHosts.length > 0) ? {
			allowedHosts: config.remoteGuestLogin.allowedHosts.map(host => {
				const normalized = host.trim().toLowerCase().replace(/\.$/, '');
				tryCreateUrl(`https://${normalized}`); // 不正なホスト名なら起動時に例外を投げる
				return normalized;
			}),
		} : undefined,
	};
}

function tryCreateUrl(url: string) {
	try {
		return new URL(url);
	} catch (_) {
		throw new Error(`url="${url}" is not a valid URL.`);
	}
}

function validateJobConcurrency(key: string, value: number | undefined) {
	if (value == null) return undefined;
	// BullMQ の Worker は 1 未満の concurrency を受け付けないため、起動時に設定キーを明示して落とす
	if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) {
		throw new Error(`${key}=${JSON.stringify(value)} is invalid. It must be a finite number greater than or equal to 1.`);
	}
	return value;
}

function convertRedisOptions(options: RedisOptionsSource, host: string): RedisOptionsResolved {
	return {
		...options,
		password: options.pass,
		prefix: options.prefix ?? host,
		family: options.family ?? 0,
		keyPrefix: `${options.prefix ?? host}:`,
		db: options.db ?? 0,
		// ioredis v6 の既定 (RESP3) ではなく、v5 と同じ RESP2 を既定にする
		protocol: options.protocol ?? 2,
	};
}
