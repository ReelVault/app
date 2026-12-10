import { requireOptionalNativeModule } from "expo";
import {
	type CompatibilityLevel,
	degradeCapabilities,
	formatCapabilityReport,
	type NativeCapabilities,
	type NativeDecodersModule,
	nextCompatibilityLevel,
	readHdrTransfers,
	readNativeCapabilities,
} from "./native-capabilities";

const nativeModule = requireOptionalNativeModule<NativeDecodersModule>("ReelvaultDecoders");
let cached: NativeCapabilities | undefined;
// Per app run on purpose: a transient failure must not permanently demote a device's decoders.
let compatibilityLevel: CompatibilityLevel = 0;

/** The device's real decoders, probed once per app run; the display's HDR state is re-read every call. */
export function getNativeCapabilities(): NativeCapabilities {
	cached ??= readNativeCapabilities(nativeModule);
	const current = { ...cached, hdrTransfers: readHdrTransfers(nativeModule, cached.videoCodecs) };

	return degradeCapabilities(current, compatibilityLevel);
}

/** Falls back to safer capabilities after a decode failure. False when already at the safest level. */
export function escalateCompatibility(): boolean {
	const next = nextCompatibilityLevel(compatibilityLevel);
	if (next === null) return false;
	compatibilityLevel = next;

	return true;
}

/** Full capability report as text, for the settings "share report" action. */
export function getCapabilityReport(): string {
	return formatCapabilityReport(getNativeCapabilities(), compatibilityLevel, nativeModule);
}
