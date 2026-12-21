import { describe, expect, test } from "bun:test";

import {
	migratePushStatusState,
	parsePushStatus,
	type PushStatus,
	pushStatusText,
	scopePushStatus,
} from "@/platforms/phone/features/notifications/push/push-status";

const SERVER = "http://192.168.1.10:3030";

const messages = {
	settingsPushStatusRegistered: () => "registered",
	settingsPushStatusRegistering: () => "registering",
	settingsPushStatusPermissionDenied: () => "permissionDenied",
	settingsPushStatusUnsupported: () => "unsupported",
	settingsPushStatusRefusedDisabled: () => "refusedDisabled",
	settingsPushStatusRefusedLimit: () => "refusedLimit",
	settingsPushStatusRefused: (code: string) => `refused:${code}`,
	settingsPushStatusError: () => "error",
};

describe("push status text for the settings row", () => {
	test("renders a message for every registration state and offers retry only where it can help", () => {
		const cases: Array<{ status: PushStatus; message: string; canRetry: boolean }> = [
			{ status: { kind: "registering" }, message: "registering", canRetry: false },
			{
				status: { kind: "registered", serverId: SERVER, profileId: "profile-a", deviceId: "device-1" },
				message: "registered",
				canRetry: false,
			},
			{ status: { kind: "permissionDenied" }, message: "permissionDenied", canRetry: true },
			{ status: { kind: "unsupported" }, message: "unsupported", canRetry: true },
			{ status: { kind: "refused", code: "notifications.push_disabled" }, message: "refusedDisabled", canRetry: true },
			{ status: { kind: "refused", code: "notifications.push_device_limit" }, message: "refusedLimit", canRetry: true },
			{ status: { kind: "refused", code: "notifications.invalid_token" }, message: "refused:notifications.invalid_token", canRetry: true },
			{ status: { kind: "error" }, message: "error", canRetry: true },
		];

		for (const { status, message, canRetry } of cases) {
			expect(pushStatusText(status, messages)).toEqual({ message, canRetry });
		}
	});

	test("shows no row while idle, when push is not wanted or the device was released", () => {
		expect(pushStatusText({ kind: "idle" }, messages)).toBeUndefined();
	});
});

describe("push status scoped to the active identity", () => {
	const registered: PushStatus = { kind: "registered", serverId: SERVER, profileId: "profile-a", deviceId: "device-1" };

	test("keeps a registration belonging to the active server and profile", () => {
		expect(scopePushStatus(registered, { serverId: SERVER, profileId: "profile-a" })).toEqual(registered);
	});

	test("shows a registration from another profile, server or without an active identity as registering", () => {
		expect(scopePushStatus(registered, { serverId: SERVER, profileId: "profile-b" })).toEqual({ kind: "registering" });
		expect(scopePushStatus(registered, { serverId: "http://192.168.1.11:3030", profileId: "profile-a" })).toEqual({
			kind: "registering",
		});
		expect(scopePushStatus(registered, { serverId: undefined, profileId: undefined })).toEqual({ kind: "registering" });
	});

	test("leaves every other status untouched", () => {
		const statuses: PushStatus[] = [
			{ kind: "idle" },
			{ kind: "registering" },
			{ kind: "refused", code: "notifications.push_disabled" },
			{ kind: "permissionDenied" },
			{ kind: "unsupported" },
			{ kind: "error" },
		];
		for (const status of statuses) {
			expect(scopePushStatus(status, { serverId: SERVER, profileId: "profile-b" })).toEqual(status);
		}
	});
});

describe("stored push status", () => {
	test("round-trips every state through parsing", () => {
		const states: PushStatus[] = [
			{ kind: "idle" },
			{ kind: "unsupported" },
			{ kind: "permissionDenied" },
			{ kind: "registering" },
			{ kind: "registered", serverId: SERVER, profileId: "profile-a", deviceId: "device-1" },
			{ kind: "registered", serverId: SERVER, profileId: undefined, deviceId: "device-1" },
			{ kind: "refused", code: "notifications.push_disabled" },
			{ kind: "error" },
		];

		for (const status of states) {
			expect(parsePushStatus(structuredClone(status))).toEqual(status);
		}
	});

	test("rejects malformed or incomplete states", () => {
		expect(parsePushStatus(undefined)).toBeUndefined();
		expect(parsePushStatus("registered")).toBeUndefined();
		expect(parsePushStatus({ kind: "unknown" })).toBeUndefined();
		expect(parsePushStatus({ kind: "registered", serverId: SERVER })).toBeUndefined();
		expect(parsePushStatus({ kind: "registered", serverId: SERVER, deviceId: "", profileId: undefined })).toBeUndefined();
		expect(parsePushStatus({ kind: "refused" })).toBeUndefined();
		expect(parsePushStatus({ kind: "refused", code: "" })).toBeUndefined();
	});

	test("migration keeps a valid status and falls back to idle for anything else", () => {
		const registered: PushStatus = { kind: "registered", serverId: SERVER, profileId: undefined, deviceId: "device-1" };

		expect(migratePushStatusState({ status: registered })).toEqual({ status: registered });
		expect(migratePushStatusState({ status: { kind: "refused", code: "notifications.push_disabled" } })).toEqual({
			status: { kind: "refused", code: "notifications.push_disabled" },
		});
		expect(migratePushStatusState({ status: { kind: "bogus" } })).toEqual({ status: { kind: "idle" } });
		expect(migratePushStatusState(undefined)).toEqual({ status: { kind: "idle" } });
		expect(migratePushStatusState("junk")).toEqual({ status: { kind: "idle" } });
	});
});
