import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import { AppBar } from "@/components/ui/app-bar";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";
import { spacing } from "@/lib/theme";

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	camera: {
		flex: 1,
		width: "100%",
	},
	actions: {
		gap: spacing.sm,
	},
});

function codeFromScan(data: string): string | undefined {
	const trimmed = data.trim();
	if (trimmed.length === 0) return undefined;
	try {
		return new URL(trimmed).searchParams.get("code") ?? undefined;
	} catch {
		return trimmed.toUpperCase();
	}
}

export default function QuickConnectScanScreen() {
	const router = useRouter();
	const [permission, requestPermission] = useCameraPermissions();
	const status = useSessionStore((state) => state.status);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const redeemQuickConnect = useSessionStore((state) => state.redeemQuickConnect);
	const [scanned, setScanned] = useState(false);
	const [busy, setBusy] = useState(false);
	const handled = useRef(false);

	useEffect(() => {
		if (!permission?.granted) detach(requestPermission());
	}, [permission, requestPermission]);

	useEffect(() => {
		if (status === "ready") router.replace("/(main)/home");
		else if (status === "profileRequired") router.replace("/auth/profiles");
	}, [status, router]);

	const onBarcodeScanned = ({ data }: { data: string }): void => {
		if (handled.current) return;
		const code = codeFromScan(data);
		if (code === undefined) return;
		handled.current = true;
		setScanned(true);
		detach(withBusy(setBusy, () => redeemQuickConnect(code)));
	};

	return (
		<Screen>
			<Stack gap="md" style={styles.container}>
				<AppBar title={t().scanQrButton()} onBack={() => router.back()} />
				<AppText variant="body">{t().scanQrIntro()}</AppText>
				{permission?.granted ? (
					<CameraView
						style={styles.camera}
						barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
						onBarcodeScanned={scanned ? undefined : onBarcodeScanned}
					/>
				) : null}
				{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
				<Stack gap="sm">
					<AppButton label={t().backToLoginButton()} variant="ghost" loading={busy} onPress={() => router.back()} />
				</Stack>
			</Stack>
		</Screen>
	);
}
