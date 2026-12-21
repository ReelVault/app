import { describe, expect, test } from "bun:test";

import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";

import { isTlsCertificateError } from "@/common/lib/network-errors";

const URL = "https://192.168.1.10:3030/v1/setup";

describe("isTlsCertificateError", () => {
	test("recognizes certificate failures carried on the network error cause", () => {
		const selfSigned = new NetworkError("Network request failed", URL, new Error("SSL peer certificate or SSH remote key was not OK"));
		const unknownCa = new NetworkError("Network request failed", URL, new Error("Trust anchor for certification path not found."));
		const hostname = new NetworkError("Network request failed", URL, new Error("Hostname mismatch in certificate chain"));

		expect(isTlsCertificateError(selfSigned)).toBe(true);
		expect(isTlsCertificateError(unknownCa)).toBe(true);
		expect(isTlsCertificateError(hostname)).toBe(true);
	});

	test("finds a wrapped or nested cause and structured error codes", () => {
		const nested = new Error("outer", {
			cause: new Error("javax.net.ssl.SSLHandshakeException: sun.security.validator.ValidatorException"),
		});
		const wrapped = new NetworkError("Network request failed", URL, nested);
		const codeOnly = Object.assign(new Error("request failed"), { code: "ERR_CERT_AUTHORITY_INVALID" });

		expect(isTlsCertificateError(wrapped)).toBe(true);
		expect(isTlsCertificateError(codeOnly)).toBe(true);
		expect(isTlsCertificateError("self-signed certificate")).toBe(true);
	});

	test("recognizes common NSError certificate codes even when the message is localized", () => {
		expect(isTlsCertificateError(Object.assign(new Error("operacja nie może zostać ukończona"), { code: -1202 }))).toBe(true);
		expect(isTlsCertificateError({ errorCode: "-1200" })).toBe(true);
		expect(isTlsCertificateError(Object.assign(new Error("offline"), { code: -1009 }))).toBe(false);
	});

	test("keeps ordinary unreachable, timeout and server errors out of the certificate path", () => {
		expect(isTlsCertificateError(new NetworkError("Network request failed", URL, new TypeError("fetch failed")))).toBe(false);
		expect(isTlsCertificateError(new NetworkError("Network request failed", URL))).toBe(false);
		expect(isTlsCertificateError(new TimeoutError(URL, 8_000))).toBe(false);
		expect(isTlsCertificateError(new ReelVaultError(500, "Internal Server Error", { code: "server.boom" }, URL))).toBe(false);
		expect(isTlsCertificateError("timeout waiting for server")).toBe(false);
		expect(isTlsCertificateError(undefined)).toBe(false);
	});

	test("stops on a cyclic cause chain instead of looping", () => {
		const cyclic: { message: string; cause?: unknown } = { message: "network unavailable" };
		cyclic.cause = cyclic;

		expect(isTlsCertificateError(cyclic)).toBe(false);
	});
});
