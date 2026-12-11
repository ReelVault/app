import type { QuickConnectInitiateResponse } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { reelvault } from "@/common/api/runtime";
import { t } from "@/common/i18n/messages";
import { withBusy } from "@/common/lib/async";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { decideQuickConnectScan, parseQuickConnectPayload } from "./quick-connect-payload";
import { quickConnectNotice, quickConnectStartErrorMessage, selectSignedIn, useSessionStore } from "./session-store";

export type QuickConnectMode = "choice" | "show" | "enter";

const POLL_INTERVAL_MS = 3_000;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1_000;

export function quickConnectExpiryText(secondsLeft: number | undefined): string {
	if (secondsLeft === undefined || secondsLeft === 0) return t().codeExpired();
	if (secondsLeft < SECONDS_PER_MINUTE) return t().codeExpiresInSeconds(secondsLeft);
	return t().codeExpiresIn(Math.ceil(secondsLeft / SECONDS_PER_MINUTE));
}

/**
 * The pairing state machine shared by the phone and TV screens: initiate a
 * code, poll until it is authorized, adopt the token, or redeem a typed code.
 * The screens only differ in how they render it.
 */
export function useQuickConnect() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const signedIn = useSessionStore(selectSignedIn);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const adoptToken = useSessionStore((state) => state.adoptToken);
	const redeemQuickConnect = useSessionStore((state) => state.redeemQuickConnect);
	const clearError = useSessionStore((state) => state.clearError);
	const [mode, setMode] = useState<QuickConnectMode>("choice");
	const [initiated, setInitiated] = useState<QuickConnectInitiateResponse | undefined>();
	const [code, setCode] = useState("");
	const [initiating, setInitiating] = useState(false);
	const [redeemLoading, setRedeemLoading] = useState(false);
	const [localError, setLocalError] = useState<string | undefined>();
	const [expiresAt, setExpiresAt] = useState<number | undefined>();
	const [secondsLeft, setSecondsLeft] = useState<number | undefined>();
	const settled = useRef(false);

	useEffect(() => {
		clearError();
	}, [clearError]);

	useEffect(() => {
		if (status === "ready") router.replace("/(main)/home");
		else if (status === "profileRequired") router.replace("/auth/profiles");
	}, [status, router]);

	useEffect(() => {
		if (expiresAt === undefined) return noop;
		const timer = setInterval(() => {
			setSecondsLeft(Math.max(0, Math.round((expiresAt - Date.now()) / MS_PER_SECOND)));
		}, MS_PER_SECOND);
		return () => clearInterval(timer);
	}, [expiresAt]);

	const finishAdoption = useCallback(
		async (token: string): Promise<void> => {
			try {
				await adoptToken(token);
			} catch {
				setMode("choice");
				setLocalError(t().quickConnectAdoptFailed());
				return;
			}
			if (selectSignedIn(useSessionStore.getState())) return;
			setMode("choice");
			setLocalError(t().quickConnectAdoptFailed());
		},
		[adoptToken],
	);

	useEffect(() => {
		if (mode !== "show" || !initiated) return noop;
		let cancelled = false;
		const isCancelled = (): boolean => cancelled;
		const timer = setInterval(() => {
			if (cancelled || settled.current || status === "ready" || status === "profileRequired") return;
			if (expiresAt !== undefined && expiresAt <= Date.now()) return;
			detach(
				(async () => {
					try {
						const check = await reelvault.auth.quickConnectCheck(initiated.secret);
						if (isCancelled() || settled.current || !check.authenticated || !check.token) return;
						settled.current = true;
						await finishAdoption(check.token);
					} catch {
						return;
					}
				})(),
			);
		}, POLL_INTERVAL_MS);
		return () => {
			cancelled = true;
			clearInterval(timer);
		};
	}, [mode, initiated, finishAdoption, status, expiresAt]);

	const startShow = async (): Promise<void> => {
		settled.current = false;
		setLocalError(undefined);
		try {
			const initiate = await withBusy(setInitiating, () => reelvault.auth.quickConnectInitiate());
			setInitiated(initiate);
			setExpiresAt(Date.now() + initiate.expiresIn * MS_PER_SECOND);
			setSecondsLeft(initiate.expiresIn);
			setMode("show");
		} catch (startError) {
			setLocalError(quickConnectStartErrorMessage(startError));
		}
	};

	const submitCode = async (): Promise<void> => {
		const payload = parseQuickConnectPayload(code, "redeem");
		const decision = decideQuickConnectScan({ payload, signedIn, currentServer: serverUrl });
		if (payload === null || decision !== "redeem") {
			setLocalError(quickConnectNotice(decision));
			return;
		}
		setLocalError(undefined);
		await withBusy(setRedeemLoading, () => redeemQuickConnect(payload.code));
	};

	return {
		router,
		mode,
		setMode,
		initiated,
		code,
		setCode,
		initiating,
		redeemLoading,
		localError,
		errorMessage,
		secondsLeft,
		startShow,
		submitCode,
	};
}
