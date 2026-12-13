export interface NetInfoConnection {
	isConnected: boolean | null;
	isInternetReachable?: boolean | null;
}

/** A self-hosted server on the LAN needs no WAN: link presence is what pauses queries, and server reachability is reported separately. */
export function netInfoOnline(state: NetInfoConnection): boolean {
	return state.isConnected === true;
}
