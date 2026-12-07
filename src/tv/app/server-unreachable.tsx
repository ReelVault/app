import CloudOff from "lucide-react-native/icons/cloud-off";
import { useServerUnreachableScreen } from "@/features/session/use-server-unreachable-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { TvButton } from "@/tv/ui/tv-button";
import { TvStatePanel } from "@/tv/ui/tv-panels";

export default function TvServerUnreachableScreen() {
	const { router, validating, retry } = useServerUnreachableScreen();

	return (
		<TvStatePanel icon={CloudOff} title={t().errorGeneric()} message={t().errorNetwork()}>
			<TvButton primary label={t().retryButton()} disabled={validating} onPress={() => detach(retry())} />
			<TvButton label={t().sessionExpiredServers()} onPress={() => router.replace("/servers")} />
		</TvStatePanel>
	);
}
