import { AppRoot, AppStack } from "@/common/ui/app-root";
import { OfflineBanner } from "@/common/ui/offline-banner";

export default function TvLayout() {
	return (
		<AppRoot>
			<AppStack extras={<OfflineBanner />} />
		</AppRoot>
	);
}
