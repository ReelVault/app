import { API_CONTRACT_VERSION } from "@reelvault/sdk/common";

export type ServerContractVerdict = "compatible" | "server_older" | "app_older" | "unknown";

/** `GET /server` fields this check needs; an older server may not send the contract pair. */
export interface ServerContractInfo {
	readonly apiContractVersion?: string | undefined;
	readonly minWebVersion?: string | undefined;
}

type ParsedContract = readonly [number, number, number];

const CONTRACT_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;

function parseContract(version: string | undefined): ParsedContract | null {
	if (version === undefined) return null;
	const match = CONTRACT_PATTERN.exec(version.trim());
	if (match === null) return null;
	return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareContracts(left: ParsedContract, right: ParsedContract): number {
	for (let index = 0; index < left.length; index += 1) {
		const order = (left[index] ?? 0) - (right[index] ?? 0);
		if (order !== 0) return Math.sign(order);
	}
	return 0;
}

/**
 * Whether this app build can talk to a server, from `GET /server`: a server answers
 * every contract between `minWebVersion` (its oldest, through the compat layer) and
 * `apiContractVersion` (its newest). A server newer than the app still answers it
 * through that layer; a server older than the app, or one that already dropped the
 * app's contract, cannot. Missing or unparseable versions never block - an old
 * server that does not report them keeps working exactly as before.
 */
export function serverContractVerdict(server: ServerContractInfo, appContract: string = API_CONTRACT_VERSION): ServerContractVerdict {
	const app = parseContract(appContract);
	const newest = parseContract(server.apiContractVersion);
	const oldest = parseContract(server.minWebVersion);
	if (app === null || newest === null || oldest === null) return "unknown";
	if (compareContracts(newest, app) < 0) return "server_older";
	if (compareContracts(oldest, app) > 0) return "app_older";
	return "compatible";
}
