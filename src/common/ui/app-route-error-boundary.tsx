import type { ReactNode } from "react";
import { useEffect } from "react";

import { detach } from "@/common/lib/detach";
import { appErrorCode, recordAppError } from "@/common/lib/global-error-handler";

import { RootErrorFallback } from "./root-error-fallback";

interface AppRouteErrorBoundaryProps {
	error: Error;
	retry: () => Promise<void>;
}

/** Shared Expo Router ErrorBoundary body: reports the render error and offers a retry. */
export function AppRouteErrorBoundary({ error, retry }: AppRouteErrorBoundaryProps): ReactNode {
	useEffect(() => {
		recordAppError(error, { source: "boundary" });
	}, [error]);
	return <RootErrorFallback code={appErrorCode(error)} onRetry={() => detach(retry())} />;
}
