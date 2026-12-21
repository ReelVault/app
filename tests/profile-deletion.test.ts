import { describe, expect, test } from "bun:test";

import { deleteProfileAndSyncSession } from "@/common/features/session/profile-deletion";

function eventsRecorder(): { events: string[]; deps: Parameters<typeof deleteProfileAndSyncSession>[0] } {
	const events: string[] = [];
	return {
		events,
		deps: {
			deleteProfile: () => {
				events.push("delete");
				return Promise.resolve();
			},
			profileId: "profile-a",
			activeProfileId: "profile-a",
			invalidateProfiles: () => {
				events.push("invalidate");
				return Promise.resolve();
			},
			validateSession: () => {
				events.push("validate");
				return Promise.resolve();
			},
		},
	};
}

describe("deleteProfileAndSyncSession", () => {
	test("deleting the active profile re-derives the session after refreshing the profile list", async () => {
		const { events, deps } = eventsRecorder();

		await deleteProfileAndSyncSession(deps);

		expect(events).toEqual(["delete", "invalidate", "validate"]);
	});

	test("deleting another profile refreshes the list without touching the active session", async () => {
		const { events, deps } = eventsRecorder();
		deps.activeProfileId = "profile-b";

		await deleteProfileAndSyncSession(deps);

		expect(events).toEqual(["delete", "invalidate"]);
	});

	test("a refused delete leaves the session and the list untouched", async () => {
		const { events, deps } = eventsRecorder();
		deps.deleteProfile = () => {
			events.push("delete");
			return Promise.reject(new Error("refused"));
		};

		await expect(deleteProfileAndSyncSession(deps)).rejects.toThrow("refused");

		expect(events).toEqual(["delete"]);
	});
});
