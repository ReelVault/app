import Clapperboard from "lucide-react-native/icons/clapperboard";
import { useCompanyMetadataScreen } from "@/common/features/browse/use-company-metadata-screen";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { toCardItem } from "@/common/lib/media-images";
import { AppBar } from "@/platforms/phone/ui/app-bar";
import { PosterGrid } from "@/platforms/phone/ui/poster-grid";
import { QueryState } from "@/platforms/phone/ui/query-state";
import { Screen } from "@/platforms/phone/ui/screen";
import { SkeletonGrid } from "@/platforms/phone/ui/skeleton";

export default function CompanyScreen() {
	const { router, serverUrl, title, query } = useCompanyMetadataScreen();
	const items = (query.data ?? []).map((item) => toCardItem(serverUrl, item));

	return (
		<Screen>
			<AppBar title={title} onBack={() => router.back()} />
			<QueryState
				loading={query.isLoading}
				failed={query.isError}
				onRetry={() => detach(query.refetch())}
				empty={items.length === 0}
				icon={Clapperboard}
				emptyTitle={t().emptyGeneric()}
				skeleton={<SkeletonGrid rows={3} />}
			>
				<PosterGrid items={items} onPressItem={(metadataId) => router.push(`/details/${metadataId}`)} />
			</QueryState>
		</Screen>
	);
}
