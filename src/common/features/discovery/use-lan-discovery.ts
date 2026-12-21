import { useQuery } from "@tanstack/react-query";

import { type DiscoveredServer, discoverLanServers, type DiscoveryTransport } from "./lan-discovery";
import { lanDiscoveryTransport } from "./native-discovery-transport";

const LAN_DISCOVERY_QUERY_KEY = ["lan-discovery"] as const;

interface LanDiscovery {
	readonly available: boolean;
	readonly scanning: boolean;
	readonly scanned: boolean;
	readonly failed: boolean;
	readonly servers: readonly DiscoveredServer[];
	scan(): Promise<void>;
}

export function useLanDiscovery(transport: DiscoveryTransport = lanDiscoveryTransport): LanDiscovery {
	const query = useQuery({
		queryKey: LAN_DISCOVERY_QUERY_KEY,
		queryFn: (): Promise<DiscoveredServer[]> => discoverLanServers(transport),
		enabled: transport.available,
		refetchOnMount: "always",
		retry: false,
	});

	return {
		available: transport.available,
		scanning: query.isFetching,
		// Only a completed scan counts as scanned; a failed one is reported as failed, not as empty.
		scanned: query.isSuccess,
		failed: query.isError,
		// A failed refetch keeps the previous data in React Query; after an error the
		// stale list must not render as if it were the current scan result.
		servers: query.isError ? [] : (query.data ?? []),
		scan: async (): Promise<void> => {
			await query.refetch();
		},
	};
}
