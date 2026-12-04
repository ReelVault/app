import { NetworkError, TimeoutError } from "@reelvault/sdk/client";

type DownloadsView = "saved-copies" | "error" | "list";

interface DownloadsViewInput {
	online: boolean;
	queryFailed: boolean;
	failure: unknown;
	copyCount: number;
}

function isUnreachable(failure: unknown): boolean {
	return failure instanceof NetworkError || failure instanceof TimeoutError;
}

export function downloadsView({ online, queryFailed, failure, copyCount }: DownloadsViewInput): DownloadsView {
	const unreachable = !online || (queryFailed && isUnreachable(failure));
	if (unreachable) return copyCount > 0 ? "saved-copies" : "list";
	return queryFailed ? "error" : "list";
}
