import { useQuery } from "@tanstack/react-query";

import { reelvault } from "@/common/api/runtime";
import type { InsightsRange } from "@/common/features/insights/insights-logic";
import { useSessionStore } from "@/common/features/session/session-store";

export function useInsights(range: InsightsRange) {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: ["insights", range],
		queryFn: () => reelvault.me.getInsights(range),
		staleTime: 60_000,
		enabled: ready,
	});
}

export function useWrappedInsights() {
	const ready = useSessionStore((state) => state.status === "ready");
	return useQuery({
		queryKey: ["wrapped"],
		queryFn: () => reelvault.me.getWrapped(),
		staleTime: 300_000,
		enabled: ready,
	});
}
