import { describe, expect, test } from "bun:test";

import { serverContractVerdict } from "@/common/lib/server-contract";

const APP = "1.7.0";

describe("serverContractVerdict", () => {
	test("a server answering the app's contract is compatible", () => {
		expect(serverContractVerdict({ apiContractVersion: "1.7.0", minWebVersion: "1.7.0" }, APP)).toBe("compatible");
	});

	test("a newer server is compatible while its compat floor still answers the app", () => {
		expect(serverContractVerdict({ apiContractVersion: "1.8.0", minWebVersion: "1.7.0" }, APP)).toBe("compatible");
		expect(serverContractVerdict({ apiContractVersion: "2.0.0", minWebVersion: "1.6.0" }, APP)).toBe("compatible");
	});

	test("a server older than the app is reported as server_older", () => {
		expect(serverContractVerdict({ apiContractVersion: "1.6.0", minWebVersion: "1.6.0" }, APP)).toBe("server_older");
		expect(serverContractVerdict({ apiContractVersion: "1.6.9", minWebVersion: "1.6.0" }, APP)).toBe("server_older");
	});

	test("a server that dropped the app's contract is reported as app_older", () => {
		expect(serverContractVerdict({ apiContractVersion: "1.8.0", minWebVersion: "1.8.0" }, APP)).toBe("app_older");
	});

	test("versions compare numerically, not as text", () => {
		// As text, "1.10.0" sorts before "1.9.0"; as versions it is newer.
		expect(serverContractVerdict({ apiContractVersion: "1.10.0", minWebVersion: "1.8.0" }, "1.9.0")).toBe("compatible");
		expect(serverContractVerdict({ apiContractVersion: "1.9.0", minWebVersion: "1.9.0" }, "1.10.0")).toBe("server_older");
	});

	test("missing or unparseable versions never block", () => {
		expect(serverContractVerdict({}, APP)).toBe("unknown");
		expect(serverContractVerdict({ apiContractVersion: "1.6.0" }, APP)).toBe("unknown");
		expect(serverContractVerdict({ minWebVersion: "1.6.0" }, APP)).toBe("unknown");
		expect(serverContractVerdict({ apiContractVersion: "next", minWebVersion: "1.6.0" }, APP)).toBe("unknown");
		expect(serverContractVerdict({ apiContractVersion: "1.6.0", minWebVersion: "1.6.0" }, "dev")).toBe("unknown");
	});

	test("surrounding whitespace in a reported version is tolerated", () => {
		expect(serverContractVerdict({ apiContractVersion: " 1.7.0 ", minWebVersion: "1.7.0" }, APP)).toBe("compatible");
	});
});
