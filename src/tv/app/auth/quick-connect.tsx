import type { QuickConnectInitiateResponse } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { reelvault } from "@/client/runtime";
import { BrandLogo } from "@/components/ui/brand-logo";
import { decideQuickConnectScan, parseQuickConnectPayload } from "@/features/session/quick-connect-payload";
import { quickConnectNotice, quickConnectStartErrorMessage, selectSignedIn, useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
import { noop } from "@/lib/noop";
import { TvButton } from "@/tv/ui/tv-button";
import { TvSplitLayout } from "@/tv/ui/tv-split-layout";
import { TvText } from "@/tv/ui/tv-text";
import { TvTextField } from "@/tv/ui/tv-text-field";
import { tvColors } from "@/tv/ui/tv-theme";

type QuickConnectMode = "choice" | "show" | "enter";
const POLL_INTERVAL_MS = 3_000;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;

function expiryText(secondsLeft: number | undefined): string {
	if (secondsLeft === undefined || secondsLeft === 0) return t().codeExpired();
	if (secondsLeft < SECONDS_PER_MINUTE) return t().codeExpiresInSeconds(secondsLeft);
	return t().codeExpiresIn(Math.ceil(secondsLeft / SECONDS_PER_MINUTE));
}

export default function TvQuickConnectScreen() {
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
	const submitIfReady = (): void => {
		if (code.trim().length > 0 && !redeemLoading) detach(submitCode());
	};

	return (
		<TvSplitLayout
			brand={
				<>
					<BrandLogo size={36} />
					<TvText variant="body">{t().quickConnectIntro()}</TvText>
				</>
			}
		>
			<TvText variant="heading">{t().quickConnectTitle()}</TvText>
			{mode === "choice" ? (
				<>
					<TvButton primary label={t().showCodeButton()} disabled={initiating} onPress={() => detach(startShow())} />
					<TvButton label={t().enterCodeButton()} onPress={() => setMode("enter")} />
				</>
			) : null}
			{mode === "show" && initiated ? (
				<>
					<TvText variant="body">{t().showCodeIntro()}</TvText>
					<TvText variant="hero" color={tvColors.textPrimary} style={{ textAlign: "center", letterSpacing: 8 }}>
						{initiated.code}
					</TvText>
					<TvText variant="caption">{expiryText(secondsLeft)}</TvText>
					{secondsLeft === 0 ? (
						<TvButton primary label={t().newCodeButton()} disabled={initiating} onPress={() => detach(startShow())} />
					) : null}
				</>
			) : null}
			{mode === "enter" ? (
				<>
					<TvText variant="body">{t().enterCodeIntro()}</TvText>
					<TvTextField
						label={t().pairingCodeLabel()}
						value={code}
						onChangeText={setCode}
						autoCapitalize="characters"
						autoCorrect={false}
						returnKeyType="done"
						onSubmitEditing={submitIfReady}
					/>
					<TvButton primary label={t().pairButton()} disabled={redeemLoading} onPress={submitIfReady} />
				</>
			) : null}
			{localError ? (
				<TvText variant="caption" color={tvColors.danger}>
					{localError}
				</TvText>
			) : null}
			{errorMessage ? (
				<TvText variant="caption" color={tvColors.danger}>
					{errorMessage}
				</TvText>
			) : null}
			<TvButton label={t().backToLoginButton()} onPress={() => router.back()} />
		</TvSplitLayout>
	);
}
