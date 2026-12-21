import { requireOptionalNativeModule } from "expo";

import {
	type CompatibilityState,
	degradeCapabilities,
	type FailureScope,
	formatCapabilityReport,
	INITIAL_COMPATIBILITY,
	type NativeCapabilities,
	type NativeDecodersModule,
	nextCompatibility,
	readHdrTransfers,
	readNativeCapabilities,
} from "./native-capabilities";

const nativeModule = requireOptionalNativeModule<NativeDecodersModule>("ReelvaultDecoders");
let cached: Promise<NativeCapabilities> | undefined;
// Per file and per app run on purpose: one title the device cannot decode must not demote every other
// title, and a transient failure must not permanently demote the device's decoders.
const compatibilityStates = new Map<string, CompatibilityState>();
const MAX_COMPATIBILITY_STATES = 128;

function stateFor(mediaFileId: string): CompatibilityState {
	return compatibilityStates.get(mediaFileId) ?? INITIAL_COMPATIBILITY;
}

/** The device's real decoders, probed once per app run; the display's HDR state is re-read every call. */
export async function getNativeCapabilities(mediaFileId: string): Promise<NativeCapabilities> {
	cached ??= readNativeCapabilities(nativeModule);
	const probed = await cached;
	const current = { ...probed, hdrTransfers: await readHdrTransfers(nativeModule, probed.videoCodecs) };

	return degradeCapabilities(current, stateFor(mediaFileId));
}

/** Falls back to safer capabilities for this file after a decode failure. False when nothing safer is left for what failed. */
export function escalateCompatibility(mediaFileId: string, scope: FailureScope): boolean {
	const next = nextCompatibility(stateFor(mediaFileId), scope);
	if (next === null) return false;
	if (!compatibilityStates.has(mediaFileId) && compatibilityStates.size >= MAX_COMPATIBILITY_STATES) {
		const oldest = compatibilityStates.keys().next().value;
		if (oldest !== undefined) compatibilityStates.delete(oldest);
	}
	compatibilityStates.set(mediaFileId, next);

	return true;
}

/** Full capability report as text, for the settings "share report" action. */
export async function getCapabilityReport(): Promise<string> {
	return formatCapabilityReport(await getNativeCapabilities(""), INITIAL_COMPATIBILITY, nativeModule);
}
