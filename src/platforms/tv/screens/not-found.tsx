import { useRouter } from "expo-router";
import SearchX from "lucide-react-native/icons/search-x";

import { t } from "@/common/i18n/messages";
import { TvButton } from "@/platforms/tv/ui/tv-button";
import { TvStatePanel } from "@/platforms/tv/ui/tv-panels";

export default function TvNotFoundScreen() {
	const router = useRouter();
	return (
		<TvStatePanel icon={SearchX} title={t().notFoundTitle()} message={t().notFoundMessage()}>
			<TvButton primary label={t().notFoundAction()} onPress={() => router.replace("/")} />
		</TvStatePanel>
	);
}
