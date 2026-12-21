import { CameraView, PermissionStatus, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import QrCode from "lucide-react-native/icons/qr-code";
import { useEffect, useRef, useState } from "react";
import { Linking, StyleSheet, View } from "react-native";

import { frameAroundPoints, type FrameRect } from "@/common/features/session/qr-frame";
import {
	decideQuickConnectScan,
	parseQuickConnectPayload,
	type QuickConnectPayload,
	type QuickConnectScanDecision,
	quickConnectScanStep,
} from "@/common/features/session/quick-connect-payload";
import { quickConnectNotice, selectSignedIn, useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { withBusy, withCleanup } from "@/common/lib/async";
import { detach } from "@/common/lib/detach";
import { noop } from "@/common/lib/noop";
import { overlay } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { AppText } from "@/platforms/phone/ui/app-text";
import { AppTextInput } from "@/platforms/phone/ui/app-text-input";
import { ConfirmDialog } from "@/platforms/phone/ui/confirm-dialog";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { iconSize } from "@/platforms/phone/ui/tokens";

const SAME_SCAN_COOLDOWN_MS = 3_000;
const DISMISSED_SCAN_COOLDOWN_MS = 30_000;
const DETECTED_FRAME_MS = 1_200;
const GUIDE_SIZE = 240;
const CORNER_LENGTH = 40;
const CORNER_WIDTH = 4;
const CORNER_RADIUS = 14;

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	camera: {
		flex: 1,
		width: "100%",
		borderRadius: CORNER_RADIUS,
		overflow: "hidden",
		backgroundColor: overlay.black,
	},
	guideLayer: {
		position: "absolute",
		top: 0,
		left: 0,
		right: 0,
		bottom: 0,
		alignItems: "center",
		justifyContent: "center",
	},
	guide: {
		width: GUIDE_SIZE,
		height: GUIDE_SIZE,
	},
	corner: {
		position: "absolute",
		width: CORNER_LENGTH,
		height: CORNER_LENGTH,
	},
	cornerTopLeft: {
		top: 0,
		left: 0,
		borderTopWidth: CORNER_WIDTH,
		borderLeftWidth: CORNER_WIDTH,
		borderTopLeftRadius: CORNER_RADIUS,
	},
	cornerTopRight: {
		top: 0,
		right: 0,
		borderTopWidth: CORNER_WIDTH,
		borderRightWidth: CORNER_WIDTH,
		borderTopRightRadius: CORNER_RADIUS,
	},
	cornerBottomLeft: {
		bottom: 0,
		left: 0,
		borderBottomWidth: CORNER_WIDTH,
		borderLeftWidth: CORNER_WIDTH,
		borderBottomLeftRadius: CORNER_RADIUS,
	},
	cornerBottomRight: {
		bottom: 0,
		right: 0,
		borderBottomWidth: CORNER_WIDTH,
		borderRightWidth: CORNER_WIDTH,
		borderBottomRightRadius: CORNER_RADIUS,
	},
	detected: {
		position: "absolute",
		borderWidth: CORNER_WIDTH,
		borderRadius: CORNER_RADIUS,
	},
	hint: {
		position: "absolute",
		bottom: 20,
		left: 16,
		right: 16,
		alignItems: "center",
		paddingVertical: 10,
		paddingHorizontal: 14,
		borderRadius: CORNER_RADIUS,
		backgroundColor: overlay.black,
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

interface ScannedBarcode {
	data: string;
	cornerPoints: ReadonlyArray<{ x: number; y: number }>;
}

function signedInDestination(): "/auth/profiles" | "/(main)/home" {
	return useSessionStore.getState().status === "profileRequired" ? "/auth/profiles" : "/(main)/home";
}

function ScanOverlay({ detected, accent }: { detected: FrameRect | undefined; accent: string }) {
	return (
		<View pointerEvents="none" style={StyleSheet.absoluteFill}>
			<View style={styles.guideLayer}>
				<View style={styles.guide}>
					<View style={[styles.corner, styles.cornerTopLeft, { borderColor: accent }]} />
					<View style={[styles.corner, styles.cornerTopRight, { borderColor: accent }]} />
					<View style={[styles.corner, styles.cornerBottomLeft, { borderColor: accent }]} />
					<View style={[styles.corner, styles.cornerBottomRight, { borderColor: accent }]} />
				</View>
			</View>
			{detected !== undefined ? (
				<View
					style={[
						styles.detected,
						{ borderColor: accent, left: detected.left, top: detected.top, width: detected.width, height: detected.height },
					]}
				/>
			) : null}
			<View style={styles.hint}>
				<AppText variant="body" color={overlay.white}>
					{t().scanQrFrameHint()}
				</AppText>
			</View>
		</View>
	);
}

function confirmMessageFor(scan: PendingScan | undefined, accountLabel: string, serverLabel: string): string {
	return scan?.action === "approve"
		? t().quickConnectConfirmApprove(accountLabel, serverLabel)
		: t().quickConnectConfirmRedeem(serverLabel);
}

function CameraPanel({
	detected,
	accent,
	onBarcodeScanned,
	onStop,
}: {
	detected: FrameRect | undefined;
	accent: string;
	onBarcodeScanned: (barcode: ScannedBarcode) => void;
	onStop: () => void;
}) {
	return (
		<>
			<View style={styles.camera}>
				<CameraView style={StyleSheet.absoluteFill} barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={onBarcodeScanned} />
				<ScanOverlay detected={detected} accent={accent} />
			</View>
			<AppButton label={t().quickConnectTypeCodeInstead()} variant="ghost" onPress={onStop} />
		</>
	);
}

function TypedCodeForm({
	busy,
	typedCode,
	onChangeTypedCode,
	onSubmit,
}: {
	busy: boolean;
	typedCode: string;
	onChangeTypedCode: (value: string) => void;
	onSubmit: () => void;
}) {
	const { colors } = useTheme();
	return (
		<Stack gap="sm">
			<AppTextInput
				label={t().quickConnectTvCodeLabel()}
				value={typedCode}
				onChangeText={onChangeTypedCode}
				autoCapitalize="characters"
				autoCorrect={false}
			/>
			<AppButton label={t().quickConnectApproveButton()} loading={busy} onPress={onSubmit} />
			<AppText variant="caption" color={colors.textMuted}>
				{t().quickConnectOrDivider()}
			</AppText>
		</Stack>
	);
}

function CameraDeniedNotice() {
	return (
		<Stack gap="sm">
			<AppText variant="error">{t().quickConnectCameraDenied()}</AppText>
			<AppButton label={t().quickConnectOpenSettings()} variant="ghost" onPress={() => detach(Linking.openSettings())} />
		</Stack>
	);
}

function ManualPanel({
	signedIn,
	busy,
	typedCode,
	onChangeTypedCode,
	onSubmitTypedCode,
	onStartScanning,
	cameraDenied,
}: {
	signedIn: boolean;
	busy: boolean;
	typedCode: string;
	onChangeTypedCode: (value: string) => void;
	onSubmitTypedCode: () => void;
	onStartScanning: () => void;
	cameraDenied: boolean;
}) {
	const { colors } = useTheme();
	return (
		<>
			<AppText variant="body">{signedIn ? t().approveScanIntro() : t().scanQrIntro()}</AppText>
			{signedIn ? (
				<TypedCodeForm busy={busy} typedCode={typedCode} onChangeTypedCode={onChangeTypedCode} onSubmit={onSubmitTypedCode} />
			) : null}
			<AppButton
				label={t().scanQrButton()}
				variant="tonal"
				icon={<QrCode size={iconSize.md} color={colors.textPrimary} />}
				onPress={onStartScanning}
			/>
			{cameraDenied ? <CameraDeniedNotice /> : null}
		</>
	);
}

function ScanMessages({ feedback, errorMessage }: { feedback: ScanFeedback | undefined; errorMessage: string | undefined }) {
	return (
		<>
			{feedback ? <AppText variant={feedback.success ? "body" : "error"}>{feedback.text}</AppText> : null}
			{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
		</>
	);
}

function BackButton({ signedIn, onPress }: { signedIn: boolean; onPress: () => void }) {
	return (
		<Stack gap="sm">
			<AppButton label={signedIn ? t().goBack() : t().backToLoginButton()} variant="ghost" onPress={onPress} />
		</Stack>
	);
}

export default function QuickConnectScanScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const [permission, requestPermission] = useCameraPermissions();
	const signedIn = useSessionStore(selectSignedIn);
	const user = useSessionStore((state) => state.user);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const redeemQuickConnect = useSessionStore((state) => state.redeemQuickConnect);
	const approveQuickConnect = useSessionStore((state) => state.approveQuickConnect);
	const clearError = useSessionStore((state) => state.clearError);
	const [busy, setBusy] = useState(false);
	const [scanning, setScanning] = useState(false);
	const [detected, setDetected] = useState<FrameRect | undefined>();
	const [typedCode, setTypedCode] = useState("");
	const [feedback, setFeedback] = useState<ScanFeedback | undefined>();
	const [pendingScan, setPendingScan] = useState<PendingScan | undefined>();
	const inFlight = useRef(false);
	const pendingRef = useRef<PendingScan | null>(null);
	const lastScan = useRef<LastScan | null>(null);
	const approvedCode = useRef<string | null>(null);

	useEffect(() => {
		clearError();
	}, [clearError]);

	useEffect(() => {
		if (detected === undefined) return noop;
		const timer = setTimeout(() => setDetected(undefined), DETECTED_FRAME_MS);
		return () => clearTimeout(timer);
	}, [detected]);

	const runExclusive = async (task: () => Promise<void>): Promise<void> => {
		if (inFlight.current) return;
		inFlight.current = true;
		await withCleanup(
			() => withBusy(setBusy, task),
			() => {
				inFlight.current = false;
			},
		);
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
		pendingRef.current = null;
		setPendingScan(undefined);
	};

	const cancelConfirmation = (): void => {
		const scan = pendingRef.current;
		if (scan !== null && !inFlight.current) closeConfirmation(scan);
	};

	const runConfirmation = (scan: PendingScan): Promise<void> =>
		withCleanup(
			async () => {
				if (scan.action === "approve") {
					await approveTvCode(scan.code);
					return;
				}
				const redeemed = await redeemQuickConnect(scan.code);
				if (redeemed) router.replace(signedInDestination());
			},
			() => closeConfirmation(scan),
		);

	const startScanning = async (): Promise<void> => {
		const granted = permission?.granted === true || (await requestPermission()).granted;
		if (granted) setScanning(true);
	};

	const stopScanning = (): void => {
		setScanning(false);
		setDetected(undefined);
	};

	const onBarcodeScanned = ({ data, cornerPoints }: ScannedBarcode): void => {
		if (inFlight.current || pendingRef.current !== null) return;
		setDetected(frameAroundPoints(cornerPoints));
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
		if (scan !== null) detach(runExclusive(() => runConfirmation(scan)));
	};

	const cameraVisible = scanning && permission?.granted === true;
	const confirmMessage = confirmMessageFor(pendingScan, user?.email ?? t().quickConnectCurrentAccount(), serverUrl ?? "");

	return (
		<Screen>
			<Stack gap="md" style={styles.container}>
				<AppBar title={t().quickConnectTitle()} onBack={() => router.back()} />
				{cameraVisible ? (
					<CameraPanel detected={detected} accent={colors.accent} onBarcodeScanned={onBarcodeScanned} onStop={stopScanning} />
				) : (
					<ManualPanel
						signedIn={signedIn}
						busy={busy}
						typedCode={typedCode}
						onChangeTypedCode={setTypedCode}
						onSubmitTypedCode={submitTypedCode}
						onStartScanning={() => detach(startScanning())}
						cameraDenied={permission?.status === PermissionStatus.DENIED}
					/>
				)}
				<ScanMessages feedback={feedback} errorMessage={errorMessage} />
				{cameraVisible ? null : <BackButton signedIn={signedIn} onPress={() => router.back()} />}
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
