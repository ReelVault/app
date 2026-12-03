import { useRouter } from "expo-router";
import KeyRound from "lucide-react-native/icons/key-round";
import { StyleSheet, View } from "react-native";
import { AppButton } from "@/components/ui/app-button";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { StateView } from "@/components/ui/state-view";
import { t } from "@/i18n/messages";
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

export default function SessionExpiredScreen() {
	const router = useRouter();
	return (
		<Screen>
			<Stack gap="xl" justify="center" style={styles.container}>
				<StateView icon={KeyRound} title={t().sessionExpiredTitle()} message={t().sessionExpiredMessage()} />
				<View style={styles.buttons}>
					<AppButton label={t().sessionExpiredLogin()} onPress={() => router.replace("/auth/login")} />
					<AppButton label={t().sessionExpiredServers()} variant="ghost" onPress={() => router.replace("/servers")} />
				</View>
			</Stack>
		</Screen>
	);
}
