import {
	parseQuickConnectPayload as parseSdkQuickConnectPayload,
	type QuickConnectKind,
	type QuickConnectPayload,
} from "@reelvault/sdk/common";

import { normalizeServerUrl } from "@/common/lib/server-url";

export type { QuickConnectPayload };

export type QuickConnectScanDecision = "redeem" | "approve" | "needs-login" | "already-signed-in" | "other-server" | "invalid";

type QuickConnectScanStep =
	| { readonly kind: "confirm"; readonly action: "approve" | "redeem"; readonly code: string }
	| { readonly kind: "notice"; readonly decision: QuickConnectScanDecision };

interface QuickConnectScanInput {
	payload: QuickConnectPayload | null;
	signedIn: boolean;
	currentServer: string | undefined;
}

/**
 * Parses with the SDK, then canonicalizes the named server the way stored
 * server URLs are normalized, so the scan decision can compare it directly
 * against the current server.
 */
export function parseQuickConnectPayload(text: string, kind?: QuickConnectKind): QuickConnectPayload | null {
	const parsed = parseSdkQuickConnectPayload(text, kind);
	if (parsed?.server === undefined) return parsed;
	const server = normalizeServerUrl(parsed.server);
	return server === undefined ? null : { ...parsed, server };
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
