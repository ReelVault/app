import CloudOff from "lucide-react-native/icons/cloud-off";
import { StyleSheet, View } from "react-native";

import { useServerUnreachableScreen } from "@/common/features/session/use-server-unreachable-screen";
import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { isRouteVisible } from "@/common/lib/route-manifest";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { Screen } from "@/platforms/phone/ui/screen";
import { Stack } from "@/platforms/phone/ui/stack";
import { StateView } from "@/platforms/phone/ui/state-view";
import { spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	container: {
		flex: 1,
		padding: spacing.xl,
	},
	buttons: {
		gap: spacing.md,
	},
});

export default function ServerUnreachableScreen() {
	const { router, validating, retry, hasSavedLibrary, insecureServer, errorMessage } = useServerUnreachableScreen();
	const { navigation } = useMeNavigation();

	return (
		<Screen>
			<Stack gap="xl" justify="center" style={styles.container}>
				<StateView
					icon={CloudOff}
					title={insecureServer ? t().serversInsecureLabel() : t().errorGeneric()}
					message={insecureServer ? t().serversInsecureWarning() : (errorMessage ?? t().errorNetwork())}
				/>
				<View style={styles.buttons}>
					{insecureServer ? (
						<AppButton label={t().serversAdd()} onPress={() => router.push("/connect")} />
					) : (
						<AppButton label={t().retryButton()} loading={validating} onPress={() => detach(retry())} />
					)}
					{hasSavedLibrary ? (
						<AppButton label={t().serverUnreachableLibrary()} variant="tonal" onPress={() => router.replace("/(main)/home")} />
					) : null}
					{isRouteVisible("phone", "downloads", navigation) ? (
						<AppButton label={t().serverUnreachableDownloads()} variant="tonal" onPress={() => router.push("/downloads")} />
					) : null}
					<AppButton label={t().sessionExpiredServers()} variant="ghost" onPress={() => router.replace("/servers")} />
				</View>
			</Stack>
		</Screen>
	);
}
