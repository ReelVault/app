import { useRouter } from "expo-router";
import Download from "lucide-react-native/icons/download";
import Server from "lucide-react-native/icons/server";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { sessionController } from "@/client/runtime";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { iconSize, layout, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	container: {
		width: "100%",
		maxWidth: layout.formWidth,
		alignSelf: "center",
		paddingHorizontal: layout.screenX,
	},
	brand: {
		gap: spacing.xs,
	},
	connectButton: {
		alignSelf: "center",
		minWidth: 140,
	},
});

export default function ConnectScreen() {
	const router = useRouter();
	const { colors } = useTheme();
	const status = useSessionStore((state) => state.status);
	const errorMessage = useSessionStore((state) => state.errorMessage);
	const connect = useSessionStore((state) => state.connect);
	const [url, setUrl] = useState("");
	const [connecting, setConnecting] = useState(false);
	const hasSavedServers = sessionController.listServers().length > 0;

	useEffect(() => {
		if (status === "anonymous") router.replace("/auth/login");
		else if (status === "profileRequired") router.replace("/auth/profiles");
		else if (status === "ready") router.replace("/(main)/home");
	}, [status, router]);

	const submit = async (): Promise<void> => {
		setConnecting(true);
		await connect(url);
		setConnecting(false);
	};

	return (
		<Screen scroll contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}>
			<Stack gap="lg" style={styles.container}>
				<View style={styles.brand}>
					<BrandLogo size={26} />
					<AppText variant="body">{t().connectSubtitle()}</AppText>
				</View>
				{status === "setupRequired" ? <AppText variant="error">{t().setupRequiredNotice()}</AppText> : null}
				{errorMessage ? <AppText variant="error">{errorMessage}</AppText> : null}
				<AppTextInput
					label={t().serverAddressLabel()}
					value={url}
					onChangeText={setUrl}
					autoCapitalize="none"
					autoCorrect={false}
					keyboardType="url"
					placeholder="http://192.168.1.10:3030"
				/>
				<AppButton label={t().connectButton()} style={styles.connectButton} loading={connecting} onPress={() => detach(submit())} />
				{hasSavedServers ? (
					<AppButton
						label={t().sessionExpiredServers()}
						variant="ghost"
						icon={<Server size={iconSize.md} color={colors.textPrimary} />}
						onPress={() => router.push("/servers")}
					/>
				) : null}
				<AppButton
					label={t().updatesEntry()}
					variant="ghost"
					icon={<Download size={iconSize.md} color={colors.textPrimary} />}
					onPress={() => router.push("/updates")}
				/>
			</Stack>
		</Screen>
	);
}
