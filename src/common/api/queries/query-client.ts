import { QueryClient } from "@tanstack/react-query";
import { detach } from "@/common/lib/detach";
import { queryPersister } from "./query-persister";

export const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			staleTime: 30_000,
			gcTime: 5 * 60_000,
			retry: 1,
			refetchOnWindowFocus: false,
			persister: queryPersister.persisterFn,
		},
	},
});

export function resetQueryCache(): void {
	queryClient.clear();
	detach(queryPersister.removeQueries());
}

detach(queryPersister.restoreQueries(queryClient));
