import { CameraView, PermissionStatus, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Linking, StyleSheet } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import {
	decideQuickConnectScan,
	parseQuickConnectPayload,
	type QuickConnectPayload,
	type QuickConnectScanDecision,
	quickConnectScanStep,
} from "@/features/session/quick-connect-payload";
import { quickConnectNotice, selectSignedIn, useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";

const SAME_SCAN_COOLDOWN_MS = 3_000;
const DISMISSED_SCAN_COOLDOWN_MS = 30_000;

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	camera: {
		flex: 1,
		width: "100%",
	},
});

interface LastScan {
	data: string;
	until: number;
}

interface ScanFeedback {
	text: string;
	success: boolean;
}

interface PendingScan {
	action: "approve" | "redeem";
	code: string;
	data: string;
}

function signedInDestination(): "/auth/profiles" | "/(main)/home" {
	return useSessionStore.getState().status === "profileRequired" ? "/auth/profiles" : "/(main)/home";
}

export default function QuickConnectScanScreen() {
	const router = useRouter();
	const [permission, requestPermission] = useCameraPermissions();
	const signedIn = useSessionStore(selectSignedIn);
	const user = useSessionStore((state) => state.user);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const redeemQuickConnect = useSessionStore((state) => state.redeemQuickConnect);
	const approveQuickConnect = useSessionStore((state) => state.approveQuickConnect);
	const clearError = useSessionStore((state) => state.clearError);
	const [busy, setBusy] = useState(false);
	const [typedCode, setTypedCode] = useState("");
	const [feedback, setFeedback] = useState<ScanFeedback | undefined>();
	const [pendingScan, setPendingScan] = useState<PendingScan | undefined>();
	const inFlight = useRef(false);
	const pendingRef = useRef<PendingScan | undefined>(undefined);
	const lastScan = useRef<LastScan | null>(null);
	const approvedCode = useRef<string | null>(null);

	useEffect(() => {
		clearError();
	}, [clearError]);

	useEffect(() => {
		if (permission?.status === PermissionStatus.UNDETERMINED) detach(requestPermission());
	}, [permission, requestPermission]);

	const runExclusive = async (task: () => Promise<void>): Promise<void> => {
		if (inFlight.current) return;
		inFlight.current = true;
		try {
			await withBusy(setBusy, task);
		} finally {
			inFlight.current = false;
		}
	};

	const showNotice = (decision: QuickConnectScanDecision): void => {
		const notice = quickConnectNotice(decision);
		if (notice !== undefined) setFeedback({ text: notice, success: false });
	};

	const approveTvCode = async (code: string): Promise<void> => {
		const outcome = await approveQuickConnect(code);
		if (outcome.status === "approved") {
			approvedCode.current = code;
			setFeedback({ text: t().quickConnectApproved(), success: true });
			return;
		}
		if (outcome.status === "signed-in") {
			router.replace(signedInDestination());
			return;
		}
		if (outcome.status === "notice") {
			setFeedback({ text: outcome.text, success: false });
			return;
		}
		setFeedback({ text: t().quickConnectApproveFailed(), success: false });
	};

	const openConfirmation = (scan: PendingScan): void => {
		pendingRef.current = scan;
		setPendingScan(scan);
	};

	const closeConfirmation = (scan: PendingScan): void => {
		lastScan.current = { data: scan.data, until: Date.now() + DISMISSED_SCAN_COOLDOWN_MS };
		pendingRef.current = undefined;
		setPendingScan(undefined);
	};

	const cancelConfirmation = (): void => {
		const scan = pendingRef.current;
		if (scan !== undefined && !inFlight.current) closeConfirmation(scan);
	};

	const runConfirmation = async (scan: PendingScan): Promise<void> => {
		try {
			if (scan.action === "approve") {
				await approveTvCode(scan.code);
				return;
			}
			const redeemed = await redeemQuickConnect(scan.code);
			if (redeemed) router.replace(signedInDestination());
		} finally {
			closeConfirmation(scan);
		}
	};

	const onBarcodeScanned = ({ data }: { data: string }): void => {
		if (inFlight.current || pendingRef.current !== undefined) return;
		const now = Date.now();
		const previous = lastScan.current;
		if (previous?.data === data && now < previous.until) return;
		lastScan.current = { data, until: now + SAME_SCAN_COOLDOWN_MS };
		const payload: QuickConnectPayload | null = parseQuickConnectPayload(data);
		if (payload === null) {
			setFeedback({ text: t().scanQrError(), success: false });
			return;
		}
		if (payload.code === approvedCode.current) return;
		setFeedback(undefined);
		const step = quickConnectScanStep({ payload, signedIn, currentServer: serverUrl });
		if (step.kind === "confirm") {
			openConfirmation({ action: step.action, code: step.code, data });
			return;
		}
		showNotice(step.decision);
	};

	const acceptTypedCode = async (text: string): Promise<void> => {
		setFeedback(undefined);
		const payload = parseQuickConnectPayload(text, "pair");
		const decision = decideQuickConnectScan({ payload, signedIn, currentServer: serverUrl });
		if (payload !== null && decision === "approve") {
			await approveTvCode(payload.code);
			return;
		}
		showNotice(decision);
	};

	const submitTypedCode = (): void => {
		detach(runExclusive(() => acceptTypedCode(typedCode)));
	};

	const confirmPending = (): void => {
		const scan = pendingRef.current;
		if (scan !== undefined) detach(runExclusive(() => runConfirmation(scan)));
	};

	const accountLabel = user?.email ?? t().quickConnectCurrentAccount();
	const serverLabel = serverUrl ?? "";
	const confirmMessage =
		pendingScan?.action === "approve"
			? t().quickConnectConfirmApprove(accountLabel, serverLabel)
			: t().quickConnectConfirmRedeem(serverLabel);

	return (
		<Screen>
			<Stack gap="md" style={styles.container}>
				<AppBar title={t().scanQrButton()} onBack={() => router.back()} />
				<AppText variant="body">{signedIn ? t().approveScanIntro() : t().scanQrIntro()}</AppText>
				{permission?.granted ? (
					<CameraView style={styles.camera} barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={onBarcodeScanned} />
				) : null}
				{permission?.status === PermissionStatus.DENIED ? (
					<Stack gap="sm">
						<AppText variant="error">{t().quickConnectCameraDenied()}</AppText>
						<AppButton label={t().quickConnectOpenSettings()} variant="tonal" onPress={() => detach(Linking.openSettings())} />
					</Stack>
				) : null}
				{signedIn ? (
					<Stack gap="sm">
						<AppTextInput
							label={t().quickConnectTvCodeLabel()}
							value={typedCode}
							onChangeText={setTypedCode}
							autoCapitalize="characters"
							autoCorrect={false}
						/>
						<AppButton label={t().quickConnectApproveButton()} loading={busy} onPress={submitTypedCode} />
					</Stack>
				) : null}
				{feedback ? <AppText variant={feedback.success ? "body" : "error"}>{feedback.text}</AppText> : null}
				{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
				<Stack gap="sm">
					<AppButton label={signedIn ? t().goBack() : t().backToLoginButton()} variant="ghost" onPress={() => router.back()} />
				</Stack>
			</Stack>
			<ConfirmDialog
				visible={pendingScan !== undefined}
				title={t().quickConnectTitle()}
				message={confirmMessage}
				confirmLabel={t().confirmYes()}
				cancelLabel={t().confirmCancel()}
				loading={busy}
				onConfirm={confirmPending}
				onCancel={cancelConfirmation}
			/>
		</Screen>
	);
}
