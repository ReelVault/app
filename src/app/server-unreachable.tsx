import { useRouter } from "expo-router";
import CloudOff from "lucide-react-native/icons/cloud-off";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { hasSavedLibrary } from "@/client/queries/query-persister";
import { AppButton } from "@/components/ui/app-button";
import { Screen } from "@/components/ui/screen";
import { Stack } from "@/components/ui/stack";
import { StateView } from "@/components/ui/state-view";
import { useSessionStore } from "@/features/session/session-store";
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
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const validateActive = useSessionStore((state) => state.validateActive);
	const [validating, setValidating] = useState(false);
	const savedLibrary = hasSavedLibrary();

	useEffect(() => {
		if (status === "ready") router.replace("/(main)/home");
		else if (status === "profileRequired") router.replace("/auth/profiles");
		else if (status === "anonymous") router.replace("/auth/login");
		else if (status === "onboarding") router.replace("/");
	}, [status, router]);

	const retry = async (): Promise<void> => {
		setValidating(true);
		await validateActive();
		setValidating(false);
	};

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
