import { useRouter } from "expo-router";
import { useCallback } from "react";

import { backOr } from "@/common/lib/back-or";

/** A back handler that lands on `fallback` instead of exiting the app on a cold-linked screen. */
export function useBackOr(fallback: string): () => void {
	const router = useRouter();
	const goBack = useCallback(() => {
		backOr(router, fallback);
	}, [router, fallback]);
	return goBack;
}
