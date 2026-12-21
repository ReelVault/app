import { afterEach, describe, expect, test } from "bun:test";

import { getQueryClientForIdentity, queryClient, queryClientRegistry } from "@/common/api/queries/query-client";
import { queryKeys } from "@/common/api/queries/query-keys";
import { hasSavedLibraryData } from "@/common/features/session/use-saved-library";

afterEach(() => {
	queryClient.clear();
	queryClientRegistry.clear();
});

describe("hasSavedLibraryData", () => {
	test("is false with an empty cache and true once a library query holds data", () => {
		expect(hasSavedLibraryData()).toBe(false);

		queryClient.setQueryData(queryKeys.discoverList("recommendations"), { data: [] });

		expect(hasSavedLibraryData()).toBe(true);
	});

	test("ignores cached queries outside the saved-library set", () => {
		queryClient.setQueryData(queryKeys.details("meta-1"), { id: "meta-1" });
		queryClient.setQueryData(queryKeys.me, { id: "user-1" });

		expect(hasSavedLibraryData()).toBe(false);

		queryClient.setQueryData(queryKeys.continueWatching, { data: [] });

		expect(hasSavedLibraryData()).toBe(true);
	});

	test("reads only the given identity client's plain-key cache", () => {
		const clientA = getQueryClientForIdentity({ serverId: "server-a", profileId: "profile-a" });
		clientA.setQueryData(queryKeys.libraries, { data: [] });
		const clientB = getQueryClientForIdentity({ serverId: "server-b", profileId: "profile-b" });

		expect(hasSavedLibraryData(clientA)).toBe(true);
		expect(hasSavedLibraryData(clientB)).toBe(false);
	});
});
