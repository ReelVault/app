import { useRouter } from "expo-router";
import SearchX from "lucide-react-native/icons/search-x";
import { StyleSheet } from "react-native";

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
});

export default function NotFoundScreen() {
	const router = useRouter();
	return (
		<Screen>
			<Stack gap="xl" justify="center" style={styles.container}>
				<StateView icon={SearchX} title={t().notFoundTitle()} message={t().notFoundMessage()} />
				<AppButton label={t().notFoundAction()} onPress={() => router.replace("/")} />
			</Stack>
		</Screen>
	);
}
