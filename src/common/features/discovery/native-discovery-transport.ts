import { requireOptionalNativeModule } from "expo";

import { type DiscoveryTransport, type NativeDiscoveryModule, transportFromNativeModule } from "./lan-discovery";

export const lanDiscoveryTransport: DiscoveryTransport = transportFromNativeModule(
	requireOptionalNativeModule<NativeDiscoveryModule>("ReelvaultDiscovery"),
);
