import { useRouter } from "expo-router";
import KeyRound from "lucide-react-native/icons/key-round";

import { t } from "@/common/i18n/messages";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvStatePanel } from "@/platforms/tv/ui/tv-panels";

export default function TvSessionExpiredScreen() {
	const router = useRouter();
	return (
		<TvStatePanel icon={KeyRound} title={t().sessionExpiredTitle()} message={t().sessionExpiredMessage()}>
			<TvButton primary label={t().sessionExpiredLogin()} onPress={() => router.replace("/auth/login")} />
			<TvButton label={t().sessionExpiredServers()} onPress={() => router.replace("/servers")} />
		</TvStatePanel>
	);
}
