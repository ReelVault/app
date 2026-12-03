import { useRouter } from "expo-router";
import CloudOff from "lucide-react-native/icons/cloud-off";
import { useEffect, useState } from "react";
import { useSessionStore } from "@/features/session/session-store";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvStatePanel } from "@/tv/ui/tv-panels";

export default function TvServerUnreachableScreen() {
	const router = useRouter();
	const status = useSessionStore((state) => state.status);
	const validateActive = useSessionStore((state) => state.validateActive);
	const [validating, setValidating] = useState(false);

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
		<TvStatePanel icon={CloudOff} title={t().errorGeneric()} message={t().errorNetwork()}>
			<TvButton primary label={t().retryButton()} disabled={validating} onPress={() => detach(retry())} />
			<TvButton label={t().sessionExpiredServers()} onPress={() => router.replace("/servers")} />
		</TvStatePanel>
	);
}
