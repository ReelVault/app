import CloudOff from "lucide-react-native/icons/cloud-off";
import { StyleSheet, View } from "react-native";
import { hasSavedLibrary } from "@/client/queries/query-persister";
import { AppButton } from "@/components/ui/app-button";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { StateView } from "@/components/ui/state-view";
import { useServerUnreachableScreen } from "@/features/session/use-server-unreachable-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { spacing } from "@/lib/theme";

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
