import CloudOff from "lucide-react-native/icons/cloud-off";
import { StyleSheet, View } from "react-native";
import { hasSavedLibrary } from "@/common/api/queries/query-persister";
import { useServerUnreachableScreen } from "@/common/features/session/use-server-unreachable-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { spacing } from "@/common/lib/theme";
import { Stack } from "@/common/ui/stack";
import { AppButton } from "@/platforms/phone/ui/app-button";
import { Screen } from "@/platforms/phone/ui/screen";
import { StateView } from "@/platforms/phone/ui/state-view";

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
	const { router, validating, retry } = useServerUnreachableScreen();
	const savedLibrary = hasSavedLibrary();

	return (
		<Screen>
			<Stack gap="xl" justify="center" style={styles.container}>
				<StateView icon={CloudOff} title={t().errorGeneric()} message={t().errorNetwork()} />
				<View style={styles.buttons}>
					<AppButton label={t().retryButton()} loading={validating} onPress={() => detach(retry())} />
					<AppButton label={t().serverUnreachableDownloads()} variant="tonal" onPress={() => router.push("/downloads")} />
					{savedLibrary ? (
						<AppButton label={t().serverUnreachableLibrary()} variant="tonal" onPress={() => router.replace("/(main)/home")} />
					) : null}
					<AppButton label={t().sessionExpiredServers()} variant="ghost" onPress={() => router.replace("/servers")} />
				</View>
			</Stack>
		</Screen>
	);
}
