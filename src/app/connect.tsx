import Download from "lucide-react-native/icons/download";
import Server from "lucide-react-native/icons/server";
import { StyleSheet, View } from "react-native";
import { AppButton } from "@/components/ui/app-button";
import { AppText } from "@/components/ui/app-text";
import { AppTextInput } from "@/components/ui/app-text-input";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { useConnectScreen } from "@/features/session/use-connect-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { iconSize, layout, spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	container: {
		width: "100%",
		maxWidth: layout.formWidth,
		alignSelf: "center",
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
	const { colors } = useTheme();
	const { router, status, errorMessage, url, setUrl, connecting, discovery, hasSavedServers, submit } = useConnectScreen();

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
				{discovery.available ? (
					<Stack gap="sm">
						<AppButton label={t().discoveryScan()} variant="ghost" loading={discovery.scanning} onPress={() => detach(discovery.scan())} />
						{discovery.servers.map((server) => (
							<AppButton key={server.id} label={server.url} variant="ghost" onPress={() => setUrl(server.url)} />
						))}
						{discovery.scanned && !discovery.scanning && discovery.servers.length === 0 ? (
							<AppText variant="caption">{t().discoveryNone()}</AppText>
						) : null}
					</Stack>
				) : null}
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
