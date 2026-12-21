import ShieldOff from "lucide-react-native/icons/shield-off";
import { StyleSheet, View } from "react-native";

import { useAccessDeniedScreen } from "@/common/features/session/use-access-denied-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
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

export default function AccessDeniedScreen() {
	const { router, validating, retry } = useAccessDeniedScreen();
	return (
		<Screen>
			<Stack gap="xl" justify="center" style={styles.container}>
				<StateView icon={ShieldOff} title={t().accessDeniedTitle()} message={t().accessDeniedMessage()} />
				<View style={styles.buttons}>
					<AppButton label={t().retryButton()} loading={validating} onPress={() => detach(retry())} />
					<AppButton label={t().sessionExpiredServers()} variant="ghost" onPress={() => router.replace("/servers")} />
				</View>
			</Stack>
		</Screen>
	);
}
