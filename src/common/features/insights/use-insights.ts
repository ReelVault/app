import { useQuery } from "@tanstack/react-query";
import { reelvault } from "@/common/api/runtime";
import type { InsightsRange } from "@/common/features/insights/insights-logic";

export function useInsights(range: InsightsRange) {
	return useQuery({
		queryKey: ["insights", range],
		queryFn: () => reelvault.me.getInsights(range),
		staleTime: 60_000,
	});
}

export function useWrappedInsights() {
	return useQuery({
		queryKey: ["wrapped"],
		queryFn: () => reelvault.me.getWrapped(),
		staleTime: 300_000,
	});
}
