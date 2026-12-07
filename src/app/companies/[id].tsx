import Clapperboard from "lucide-react-native/icons/clapperboard";
import { AppBar } from "@/components/ui/app-bar";
import { PosterGrid } from "@/components/ui/poster-grid";
import { QueryState } from "@/components/ui/query-state";
import { Screen } from "@/components/ui/screen";
import { SkeletonGrid } from "@/components/ui/skeleton";
import { useCompanyMetadataScreen } from "@/features/browse/use-company-metadata-screen";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";
import { toCardItem } from "@/lib/media-images";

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
