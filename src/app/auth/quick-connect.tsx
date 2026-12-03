import type { QuickConnectInitiateResponse } from "@reelvault/sdk/common";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { reelvault } from "@/client/runtime";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { PageBody } from "@/components/ui/page-body";
import { Screen } from "@/components/ui/screen";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
import { noop } from "@/lib/noop";
import { typography } from "@/lib/theme";

type QuickConnectMode = "choice" | "show" | "enter";

const POLL_INTERVAL_MS = 3_000;

const styles = StyleSheet.create({
	code: {
		fontSize: typography.title,
		letterSpacing: 8,
		textAlign: "center",
	},
});

export default function QuickConnectScreen() {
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
			setSecondsLeft(Math.max(0, Math.round((expiresAt - Date.now()) / 1000)));
		}, 1000);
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
			setExpiresAt(Date.now() + initiate.expiresIn * 1000);
			setMode("show");
		} catch (startError) {
			setLocalError(startError instanceof Error ? startError.message : t().errorGeneric());
		}
	};

	const submitCode = (): Promise<void> =>
		withBusy(setRedeemLoading, async () => {
			await redeemQuickConnect(code);
		});

	return (
		<Screen scroll>
			<AppBar title={t().quickConnectTitle()} onBack={() => router.back()} />
			<PageBody>
				{mode === "choice" ? (
					<>
						<AppText variant="body">{t().quickConnectIntro()}</AppText>
						<AppButton label={t().showCodeButton()} loading={initiating} onPress={() => detach(startShow())} />
						<AppButton label={t().scanQrButton()} variant="ghost" onPress={() => router.push("/auth/quick-connect-scan")} />
						<AppButton label={t().enterCodeButton()} variant="ghost" onPress={() => setMode("enter")} />
					</>
				) : null}
				{mode === "show" && initiated ? (
					<>
						<AppText variant="body">{t().showCodeIntro()}</AppText>
						<AppText variant="title" style={styles.code}>
							{initiated.code}
						</AppText>
						<AppText variant="caption">
							{secondsLeft !== undefined && secondsLeft > 0 ? t().codeExpiresIn(Math.ceil(secondsLeft / 60)) : t().codeExpired()}
						</AppText>
					</>
				) : null}
				{mode === "enter" ? (
					<>
						<AppText variant="body">{t().enterCodeIntro()}</AppText>
						<AppTextInput
							label={t().pairingCodeLabel()}
							value={code}
							onChangeText={setCode}
							autoCapitalize="characters"
							autoCorrect={false}
						/>
						<AppButton label={t().pairButton()} loading={redeemLoading} onPress={() => detach(submitCode())} />
					</>
				) : null}
				{localError ? <AppText variant="error">{localError}</AppText> : null}
				{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
				<AppButton label={t().backToLoginButton()} variant="ghost" onPress={() => router.back()} />
			</PageBody>
		</Screen>
	);
}
