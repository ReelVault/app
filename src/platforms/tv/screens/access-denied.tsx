import ShieldOff from "lucide-react-native/icons/shield-off";

import { useAccessDeniedScreen } from "@/common/features/session/use-access-denied-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvStatePanel } from "@/platforms/tv/ui/tv-panels";

export default function TvAccessDeniedScreen() {
	const { router, validating, retry } = useAccessDeniedScreen();
	return (
		<TvStatePanel icon={ShieldOff} title={t().accessDeniedTitle()} message={t().accessDeniedMessage()}>
			<TvButton primary label={t().retryButton()} loading={validating} disabled={validating} onPress={() => detach(retry())} />
			<TvButton label={t().sessionExpiredServers()} onPress={() => router.replace("/servers")} />
		</TvStatePanel>
	);
}
