import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { type AndroidManifest, type ConfigPlugin, withAndroidManifest, withDangerousMod } from "expo/config-plugins";

import { LOCAL_HOST_SUFFIXES, LOCAL_IPV4_RANGES, LOCAL_IPV6_RANGES } from "../src/common/lib/local-network.ts";

const NETWORK_SECURITY_ATTRIBUTE = "android:networkSecurityConfig";
const NETWORK_SECURITY_RESOURCE = "@xml/network_security_config";
const INSECURE_HTTP_EXCEPTION = { NSExceptionAllowsInsecureHTTPLoads: true };
const SUBDOMAIN_INSECURE_HTTP_EXCEPTION = { NSIncludesSubdomains: true, NSExceptionAllowsInsecureHTTPLoads: true };

function localDomainElements(): string {
	return LOCAL_HOST_SUFFIXES.map((suffix) => `        <domain includeSubdomains="true">${suffix.slice(1)}</domain>`).join("\n");
}

const NETWORK_SECURITY_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <!-- Android cannot express arbitrary private IP ranges in domain rules, so cleartext stays permitted at the platform level to keep LAN HTTP working; app URL validation rejects non-local cleartext. User CAs are scoped to local domains in release and enabled app-wide only for debug builds. -->
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
    <domain-config>
${localDomainElements()}
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </domain-config>
    <debug-overrides>
        <trust-anchors>
            <certificates src="user" />
        </trust-anchors>
    </debug-overrides>
</network-security-config>
`;

export function buildIosAppTransportSecurity(allowArbitraryCleartext: boolean): Record<string, unknown> {
	if (allowArbitraryCleartext) return { NSAllowsArbitraryLoads: true };
	const exceptionDomains: Record<string, Record<string, boolean>> = {};
	for (const range of [...LOCAL_IPV4_RANGES, ...LOCAL_IPV6_RANGES, "::1"]) {
		exceptionDomains[range] = INSECURE_HTTP_EXCEPTION;
	}
	for (const suffix of LOCAL_HOST_SUFFIXES) {
		exceptionDomains[suffix.slice(1)] = SUBDOMAIN_INSECURE_HTTP_EXCEPTION;
	}
	return { NSAllowsLocalNetworking: true, NSExceptionDomains: exceptionDomains };
}

export function applyNetworkSecurityManifest(manifest: AndroidManifest): void {
	for (const application of manifest.manifest.application ?? []) {
		application.$[NETWORK_SECURITY_ATTRIBUTE] = NETWORK_SECURITY_RESOURCE;
		Reflect.deleteProperty(application.$, "android:usesCleartextTraffic");
	}
}

export function networkSecurityConfigXml(): string {
	return NETWORK_SECURITY_XML;
}

const withNetworkSecurity: ConfigPlugin = (config) =>
	withDangerousMod(
		withAndroidManifest(config, (mod) => {
			applyNetworkSecurityManifest(mod.modResults);
			return mod;
		}),
		[
			"android",
			async (mod) => {
				const directory = join(mod.modRequest.platformProjectRoot, "app/src/main/res/xml");
				await mkdir(directory, { recursive: true });
				await writeFile(join(directory, "network_security_config.xml"), NETWORK_SECURITY_XML, "utf8");
				return mod;
			},
		],
	);

export default withNetworkSecurity;
