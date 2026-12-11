import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { reelvault } from "@/common/api/runtime";
import { DOWNLOAD_POLL_INTERVAL_MS, isJobInProgress } from "@/common/features/downloads/download-logic";
import { useAcknowledgeDownloadNotifications } from "@/common/features/notifications/hooks";
import { t } from "@/common/i18n/messages";
import { detach } from "@/common/lib/detach";
import { showToast } from "@/common/lib/toast-store";

type DownloadJobAction = "cancel" | "retry" | "remove";

function useDownloadsQuery() {
	return useQuery({
		queryKey: queryKeys.downloads,
		queryFn: () => reelvault.downloads.list({}),
		refetchInterval: (state) => (state.state.data?.data.some(isJobInProgress) ? DOWNLOAD_POLL_INTERVAL_MS : false),
	});
}

function useDownloadServerAction() {
	const [busyJobId, setBusyJobId] = useState<string | null>(null);
	const mutation = useMutation({
		mutationFn: async ({ jobId, action }: { jobId: string; action: DownloadJobAction }) => {
			if (action === "cancel") await reelvault.downloads.cancel(jobId);
			if (action === "retry") await reelvault.downloads.retry(jobId);
			if (action === "remove") await reelvault.downloads.remove(jobId);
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
		jobs: query.data?.data ?? [],
		runServerAction: run,
		busyJobId,
		isPending,
		removeJobId,
		requestRemove,
		confirmRemove,
		cancelRemove,
	};
}
