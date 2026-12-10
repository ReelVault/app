import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { queryClient } from "@/client/queries/query-client";
import { queryKeys } from "@/client/queries/query-keys";
import { reelvault } from "@/client/runtime";
import { showToast } from "@/components/ui/toast-store";
import { DOWNLOAD_POLL_INTERVAL_MS, isJobInProgress } from "@/features/downloads/download-logic";
import { t } from "@/i18n/messages";
import { detach } from "@/lib/detach";

export type DownloadJobAction = "cancel" | "retry" | "remove";

export function useDownloadsQuery() {
	return useQuery({
		queryKey: queryKeys.downloads,
		queryFn: () => reelvault.downloads.list({}),
		refetchInterval: (state) => (state.state.data?.data.some(isJobInProgress) ? DOWNLOAD_POLL_INTERVAL_MS : false),
	});
}

export function useDownloadServerAction() {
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
