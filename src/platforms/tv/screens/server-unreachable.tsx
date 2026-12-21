import CloudOff from "lucide-react-native/icons/cloud-off";

import { useServerUnreachableScreen } from "@/common/features/session/use-server-unreachable-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvStatePanel } from "@/platforms/tv/ui/tv-panels";

export default function TvServerUnreachableScreen() {
	const { router, validating, retry, hasSavedLibrary, insecureServer, errorMessage } = useServerUnreachableScreen();

	return (
		<TvStatePanel
			icon={CloudOff}
			title={insecureServer ? t().serversInsecureLabel() : t().errorGeneric()}
			message={insecureServer ? t().serversInsecureWarning() : (errorMessage ?? t().errorNetwork())}
		>
			{insecureServer ? (
				<TvButton primary label={t().serversAdd()} onPress={() => router.push("/connect")} />
			) : (
				<TvButton primary label={t().retryButton()} loading={validating} disabled={validating} onPress={() => detach(retry())} />
			)}
			{hasSavedLibrary ? <TvButton label={t().serverUnreachableLibrary()} onPress={() => router.replace("/(main)/home")} /> : null}
			<TvButton label={t().sessionExpiredServers()} onPress={() => router.replace("/servers")} />
		</TvStatePanel>
	);
}
