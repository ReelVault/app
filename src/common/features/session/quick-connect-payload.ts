import { normalizeServerUrl } from "@/common/lib/server-url";

type QuickConnectKind = "pair" | "redeem";

export interface QuickConnectPayload {
	kind: QuickConnectKind;
	code: string;
	server?: string;
}

export type QuickConnectScanDecision = "redeem" | "approve" | "needs-login" | "already-signed-in" | "other-server" | "invalid";

type QuickConnectScanStep =
	| { readonly kind: "confirm"; readonly action: "approve" | "redeem"; readonly code: string }
	| { readonly kind: "notice"; readonly decision: QuickConnectScanDecision };

interface QuickConnectScanInput {
	payload: QuickConnectPayload | null;
	signedIn: boolean;
	currentServer: string | undefined;
}

interface CodeParam {
	kind: QuickConnectKind;
	value: string;
}

const QUICK_CONNECT_PATHS: ReadonlySet<string> = new Set(["/quick-connect", "/quick-connect/"]);
const HTTP_PROTOCOLS: ReadonlySet<string> = new Set(["http:", "https:"]);
const CODE_PARAM_KINDS: ReadonlyMap<string, QuickConnectKind> = new Map<string, QuickConnectKind>([
	["code", "pair"],
	["redeem", "redeem"],
]);
const SERVER_PARAM = "server";
const LINK_MARKER_PATTERN = /[/?#]/;
const SERVER_LINK_PATTERN = /^https?:\/\//i;
const NON_ALPHANUMERIC_PATTERN = /[^0-9a-zA-Z]/g;
const CODE_PATTERN = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;

function formatCode(raw: string): string | undefined {
	const normalized = raw.replaceAll(NON_ALPHANUMERIC_PATTERN, "").toUpperCase();
	if (!CODE_PATTERN.test(normalized)) return undefined;
	return `${normalized.slice(0, 4)}-${normalized.slice(4)}`;
}

function parseAbsoluteUrl(text: string): URL | undefined {
	try {
		return new URL(text);
	} catch {
		return undefined;
	}
}

function codeParamsOf(params: URLSearchParams): CodeParam[] {
	const found: CodeParam[] = [];
	for (const [name, value] of params) {
		const kind = CODE_PARAM_KINDS.get(name);
		if (kind !== undefined) found.push({ kind, value });
	}
	return found;
}

function linkParamsOf(url: URL): URLSearchParams | undefined {
	const fragment = new URLSearchParams(url.hash.slice(1));
	const query = url.searchParams;
	if (codeParamsOf(fragment).length > 0) {
		if (codeParamsOf(query).length > 0 || query.has(SERVER_PARAM)) return undefined;
		return fragment;
	}
	return fragment.has(SERVER_PARAM) ? undefined : query;
}

function isServerOrigin(url: URL): boolean {
	return url.pathname === "/" && url.search === "" && url.hash === "" && url.username === "" && url.password === "";
}

function serverOfLink(value: string): string | undefined {
	if (!SERVER_LINK_PATTERN.test(value)) return undefined;
	const url = parseAbsoluteUrl(value);
	if (url === undefined || !isServerOrigin(url)) return undefined;
	return normalizeServerUrl(value);
}

function parseLink(url: URL): QuickConnectPayload | null {
	if (!(HTTP_PROTOCOLS.has(url.protocol) && QUICK_CONNECT_PATHS.has(url.pathname))) return null;
	const params = linkParamsOf(url);
	if (params === undefined) return null;
	const codes = codeParamsOf(params);
	if (codes.length !== 1) return null;
	const [only] = codes;
	const code = formatCode(only.value);
	if (code === undefined) return null;
	const servers = params.getAll(SERVER_PARAM);
	if (servers.length === 0) return { kind: only.kind, code };
	if (servers.length !== 1) return null;
	const [rawServer] = servers;
	const server = serverOfLink(rawServer);
	return server === undefined ? null : { kind: only.kind, code, server };
}

function parseBareCode(text: string, kind: QuickConnectKind | undefined): QuickConnectPayload | null {
	if (kind === undefined) return null;
	const code = formatCode(text);
	return code === undefined ? null : { kind, code };
}

export function parseQuickConnectPayload(text: string, kind?: QuickConnectKind): QuickConnectPayload | null {
	const trimmed = text.trim();
	if (trimmed.length === 0) return null;
	if (!LINK_MARKER_PATTERN.test(trimmed)) return parseBareCode(trimmed, kind);
	const url = parseAbsoluteUrl(trimmed);
	return url === undefined ? null : parseLink(url);
}

export function decideQuickConnectScan({ payload, signedIn, currentServer }: QuickConnectScanInput): QuickConnectScanDecision {
	if (payload === null) return "invalid";
	if (payload.server !== undefined && payload.server !== currentServer) return "other-server";
	if (payload.kind === "pair") return signedIn ? "approve" : "needs-login";
	return signedIn ? "already-signed-in" : "redeem";
}

export function quickConnectScanStep(input: QuickConnectScanInput): QuickConnectScanStep {
	const decision = decideQuickConnectScan(input);
	const { payload } = input;
	if (payload !== null && (decision === "approve" || decision === "redeem")) {
		return { kind: "confirm", action: decision, code: payload.code };
	}
	return { kind: "notice", decision };
}

const QUICK_CONNECT_POLL_BASE_MS = 3_000;
const QUICK_CONNECT_POLL_MAX_MS = 15_000;

/**
 * Delay before the next authorization check: the base interval after a success,
 * doubled per consecutive failure up to the cap. A check itself can take up to
 * the client's 15 s timeout, so polls are chained after completion, never overlapped.
 */
export function nextQuickConnectDelay(consecutiveErrors: number): number {
	return Math.min(QUICK_CONNECT_POLL_MAX_MS, QUICK_CONNECT_POLL_BASE_MS * 2 ** Math.max(0, consecutiveErrors));
}

export function kindRequiredByServerCode(serverCode: string | undefined): QuickConnectKind | undefined {
	if (serverCode === "quick_connect.code_requires_authorize") return "pair";
	if (serverCode === "quick_connect.code_requires_redeem") return "redeem";
	return undefined;
}
