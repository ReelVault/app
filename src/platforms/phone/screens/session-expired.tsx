import { useRouter } from "expo-router";
import KeyRound from "lucide-react-native/icons/key-round";
import { StyleSheet, View } from "react-native";

import { t } from "@/common/i18n/messages";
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
