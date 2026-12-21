import { beforeEach, describe, expect, test } from "bun:test";

import { selectAvailableUpdate, useUpdateStore } from "@/common/features/app-update/update-store";

const release = { version: "0.3.0" };

beforeEach(() => {
	useUpdateStore.setState({ dismissedVersion: undefined, dismissedLoaded: false });
});

describe("selectAvailableUpdate", () => {
	test("offers nothing until the stored dismissal has loaded", () => {
		expect(selectAvailableUpdate(release, undefined, false)).toBeUndefined();
		expect(selectAvailableUpdate(release, "0.3.0", false)).toBeUndefined();
	});

	test("offers an update once loaded unless its version was dismissed", () => {
		expect(selectAvailableUpdate(release, undefined, true)).toBe(release);
		expect(selectAvailableUpdate(release, "0.2.0", true)).toBe(release);
		expect(selectAvailableUpdate(release, "0.3.0", true)).toBeUndefined();
		expect(selectAvailableUpdate(undefined, undefined, true)).toBeUndefined();
	});
});

describe("shared update dismissal", () => {
	test("dismissing a version updates the shared state every hook instance reads", () => {
		useUpdateStore.getState().setDismissedVersion(undefined);
		expect(selectAvailableUpdate(release, useUpdateStore.getState().dismissedVersion, useUpdateStore.getState().dismissedLoaded)).toBe(
			release,
		);

		useUpdateStore.getState().setDismissedVersion("0.3.0");

		const shared = useUpdateStore.getState();
		expect(shared.dismissedLoaded).toBe(true);
		expect(selectAvailableUpdate(release, shared.dismissedVersion, shared.dismissedLoaded)).toBeUndefined();
	});
});
