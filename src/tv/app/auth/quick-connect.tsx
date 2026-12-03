import type { QuickConnectInitiateResponse } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { reelvault } from "@/client/runtime";
import { BrandLogo } from "@/components/ui/brand-logo";
import { useSessionStore } from "@/features/session/session-store";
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

export default function TvQuickConnectScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const adoptToken = useSessionStore((state) => state.adoptToken);
	const redeemQuickConnect = useSessionStore((state) => state.redeemQuickConnect);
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
						await adoptToken(check.token);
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
	}, [mode, initiated, adoptToken, status, expiresAt]);

	const startShow = async (): Promise<void> => {
		settled.current = false;
		setLocalError(undefined);
		try {
			const initiate = await withBusy(setInitiating, () => reelvault.auth.quickConnectInitiate());
			setInitiated(initiate);
			setExpiresAt(Date.now() + initiate.expiresIn * MS_PER_SECOND);
			setMode("show");
		} catch (startError) {
			setLocalError(startError instanceof Error ? startError.message : t().errorGeneric());
		}
	};

	const submitCode = (): Promise<void> =>
		withBusy(setRedeemLoading, async () => {
			await redeemQuickConnect(code);
		});
	const submitIfReady = (): void => {
		if (code.trim().length > 0 && !redeemLoading) detach(submitCode());
	};

	const expiryText =
		secondsLeft !== undefined && secondsLeft > 0 ? t().codeExpiresIn(Math.ceil(secondsLeft / SECONDS_PER_MINUTE)) : t().codeExpired();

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
					<TvText variant="caption">{expiryText}</TvText>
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
