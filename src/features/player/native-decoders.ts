import { requireOptionalNativeModule } from "expo";
import { type NativeCapabilities, type NativeDecodersModule, readNativeCapabilities } from "./native-capabilities";

let cached: NativeCapabilities | undefined;

/** The device's real decoders, probed once per app run. */
export function getNativeCapabilities(): NativeCapabilities {
	cached ??= readNativeCapabilities(requireOptionalNativeModule<NativeDecodersModule>("ReelvaultDecoders"));

	return cached;
}
