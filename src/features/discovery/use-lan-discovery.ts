import { useCallback, useState } from "react";
import { type DiscoveredServer, type DiscoveryTransport, discoverLanServers, lanDiscoveryTransport } from "./lan-discovery";

interface LanDiscovery {
	readonly available: boolean;
	readonly scanning: boolean;
	readonly scanned: boolean;
	readonly servers: readonly DiscoveredServer[];
	scan(): Promise<void>;
}

export function useLanDiscovery(transport: DiscoveryTransport = lanDiscoveryTransport): LanDiscovery {
	const [servers, setServers] = useState<readonly DiscoveredServer[]>([]);
	const [scanning, setScanning] = useState(false);
	const [scanned, setScanned] = useState(false);

	const scan = useCallback(async (): Promise<void> => {
		setScanning(true);
		try {
			setServers(await discoverLanServers(transport));
		} catch {
			setServers([]);
		} finally {
			setScanning(false);
			setScanned(true);
		}
	}, [transport]);

	return { available: transport.available, scanning, scanned, servers, scan };
}
