import { describe, expect, test } from "bun:test";

import type { AndroidManifest } from "expo/config-plugins";

import config from "../app.config";
import { applyNetworkSecurityManifest, buildIosAppTransportSecurity, networkSecurityConfigXml } from "../plugins/with-network-security";

function createManifest(attributes: Record<string, string> = {}): AndroidManifest {
	return {
		manifest: {
			$: { "xmlns:android": "http://schemas.android.com/apk/res/android" },
			queries: [],
			application: [{ $: { "android:name": ".MainApplication", ...attributes } }],
		},
	};
}

describe("with-network-security", () => {
	test("points the Android manifest at the network security config and drops the global cleartext flag", () => {
		const manifest = createManifest({ "android:usesCleartextTraffic": "true" });
		applyNetworkSecurityManifest(manifest);
		const application = manifest.manifest.application?.[0]?.$;
		expect(application?.["android:networkSecurityConfig"]).toBe("@xml/network_security_config");
		expect(application).not.toHaveProperty("android:usesCleartextTraffic");
	});

	test("is idempotent", () => {
		const manifest = createManifest();
		applyNetworkSecurityManifest(manifest);
		const once = manifest.manifest.application?.[0]?.$;
		applyNetworkSecurityManifest(manifest);
		expect(manifest.manifest.application?.[0]?.$).toEqual(once);
	});

	test("keeps user CAs out of the global base config, scoping them to local domains and debug builds", () => {
		const xml = networkSecurityConfigXml();
		const baseConfig = xml.slice(xml.indexOf("<base-config"), xml.indexOf("</base-config>"));
		// Android network security config cannot list private IP ranges, so the platform allows cleartext
		// globally and the app's URL policy rejects non-local cleartext and warns for local HTTP.
		expect(baseConfig).toContain('cleartextTrafficPermitted="true"');
		expect(xml).toContain("Android cannot express arbitrary private IP ranges in domain rules");
		expect(baseConfig).toContain('<certificates src="system" />');
		expect(baseConfig).not.toContain('<certificates src="user" />');
		const domainConfig = xml.slice(xml.indexOf("<domain-config"), xml.indexOf("</domain-config>"));
		expect(domainConfig).toContain('<certificates src="system" />');
		expect(domainConfig).toContain('<certificates src="user" />');
		for (const domain of ["local", "lan", "home", "home.arpa", "internal", "localdomain", "localhost"]) {
			expect(domainConfig).toContain(`<domain includeSubdomains="true">${domain}</domain>`);
		}
		const debugOverrides = xml.slice(xml.indexOf("<debug-overrides>"), xml.indexOf("</debug-overrides>"));
		expect(debugOverrides).toContain('<certificates src="user" />');
	});
});

describe("buildIosAppTransportSecurity", () => {
	test("release config keeps local networking and adds IP CIDR and local-domain exceptions for LAN HTTP", () => {
		const ats = buildIosAppTransportSecurity(false);
		expect(ats).not.toHaveProperty("NSAllowsArbitraryLoads");
		expect(ats.NSAllowsLocalNetworking).toBe(true);
		const exceptions = ats.NSExceptionDomains as Record<string, Record<string, boolean>>;
		for (const range of [
			"10.0.0.0/8",
			"172.16.0.0/12",
			"192.168.0.0/16",
			"100.64.0.0/10",
			"169.254.0.0/16",
			"fc00::/7",
			"fe80::/10",
			"::1",
		]) {
			expect(exceptions[range]).toEqual({ NSExceptionAllowsInsecureHTTPLoads: true });
		}
		for (const domain of ["lan", "local", "home", "home.arpa", "internal", "localdomain", "localhost"]) {
			expect(exceptions[domain]).toEqual({ NSIncludesSubdomains: true, NSExceptionAllowsInsecureHTTPLoads: true });
		}
	});

	test("dev hatch enables arbitrary loads without the local key that would make it ignored", () => {
		const ats = buildIosAppTransportSecurity(true);
		expect(ats).toEqual({ NSAllowsArbitraryLoads: true });
		expect(ats).not.toHaveProperty("NSAllowsLocalNetworking");
	});

	test("the app config ships the release ATS policy by default", () => {
		expect(config.ios?.infoPlist?.NSAppTransportSecurity).toEqual(buildIosAppTransportSecurity(false));
	});
});
