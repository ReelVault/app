import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { flattenPages } from "@/common/features/browse/infinite-list";
import { DOWNLOAD_POLL_INTERVAL_MS, isJobInProgress } from "@/common/features/downloads/download-logic";
import { useAcknowledgeDownloadNotifications } from "@/common/features/notifications/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

type DownloadJobAction = "cancel" | "retry" | "remove";

const DOWNLOADS_PAGE_SIZE = 20;

function fetchDownloadsPage(page: number) {
	return reelvault.downloads.list({ page, limit: DOWNLOADS_PAGE_SIZE });
}

type DownloadsPage = Awaited<ReturnType<typeof fetchDownloadsPage>>;

function useDownloadsQuery() {
	return useInfiniteQuery({
		queryKey: queryKeys.downloads,
		initialPageParam: 1,
		getNextPageParam: (last: DownloadsPage) => (last.hasMore ? last.page + 1 : undefined),
		queryFn: ({ pageParam }: { pageParam: number }) => fetchDownloadsPage(pageParam),
		refetchInterval: (state) =>
			state.state.data?.pages.some((page) => page.data.some(isJobInProgress)) ? DOWNLOAD_POLL_INTERVAL_MS : false,
	});
}

function useDownloadServerAction() {
	const [busyJobId, setBusyJobId] = useState<string | null>(null);
	const mutation = useMutation({
		mutationFn: async ({ jobId, action }: { jobId: string; action: DownloadJobAction }) => {
			if (action === "cancel") await reelvault.downloads.cancel(jobId);
			if (action === "retry") await reelvault.downloads.retry(jobId);
			if (action === "remove") await reelvault.downloads.delete(jobId);
		},
		onSuccess: () => detach(queryClient.invalidateQueries({ queryKey: queryKeys.downloads })),
		onError: () => showToast(t().errorGeneric(), "error"),
		onSettled: (_data, _error, variables) => setBusyJobId((current) => (current === variables.jobId ? null : current)),
	});
	const run = (jobId: string, action: DownloadJobAction): void => {
		setBusyJobId(jobId);
		mutation.mutate({ jobId, action });
	};
	return { run, busyJobId, isPending: mutation.isPending };
}

export function useDownloadsScreenCore() {
	useAcknowledgeDownloadNotifications();
	const query = useDownloadsQuery();
	const { run, busyJobId, isPending } = useDownloadServerAction();
	const [removeJobId, setRemoveJobId] = useState<string | null>(null);
	const requestRemove = (jobId: string): void => setRemoveJobId(jobId);
	const confirmRemove = (): void => {
		if (removeJobId !== null) run(removeJobId, "remove");
		setRemoveJobId(null);
	};
	const cancelRemove = (): void => setRemoveJobId(null);
	return {
		query,
		jobs: flattenPages(query.data?.pages),
		runServerAction: run,
		busyJobId,
		isPending,
		removeJobId,
		requestRemove,
		confirmRemove,
		cancelRemove,
	};
}
