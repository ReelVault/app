import { useLocalSearchParams } from "expo-router";
import { useState } from "react";

import { useServerUrl } from "@/common/features/browse/hooks";
import { flattenPages, loadNextPage, retryLoadedPages } from "@/common/features/browse/infinite-list";
import { useClearWatchedHistory, useWatchedHistory } from "@/common/features/settings/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

/**
 * Shared state of the history screens: the title from the route param, the
 * paged watched-history query, the clear-history confirmation and the
 * load-more / retry actions. Phone renders rows, TV a grid over the same rows.
 */
export function useHistoryScreen() {
	const serverUrl = useServerUrl();
	const { name } = useLocalSearchParams<{ name?: string }>();
	const query = useWatchedHistory();
	const clearHistory = useClearWatchedHistory();
	const [clearVisible, setClearVisible] = useState(false);
	const items = flattenPages(query.data?.pages);
	const title = typeof name === "string" && name.length > 0 ? name : t().settingsHistory();

	const confirmClear = (): void => {
		clearHistory.mutate(undefined, {
			onSuccess: () => {
				showToast(t().historyCleared(), "success");
				setClearVisible(false);
			},
			onError: () => showToast(t().errorGeneric(), "error"),
		});
	};

	const cancelClear = (): void => {
		setClearVisible(false);
	};

	const retry = (): void => {
		detach(query.refetch());
	};

	const loadMore = (): void => {
		loadNextPage(query);
	};

	const retryMore = (): void => {
		retryLoadedPages(query);
	};

	return {
		serverUrl,
		query,
		items,
		title,
		clearVisible,
		setClearVisible,
		confirmClear,
		cancelClear,
		clearPending: clearHistory.isPending,
		retry,
		loadMore,
		retryMore,
	};
}
