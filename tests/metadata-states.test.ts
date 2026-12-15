import { describe, expect, test } from "bun:test";
import { withMetadataStates, withWatchedState } from "@/common/api/optimistic-updates";
import { metadataDetailsFields } from "@/common/api/queries/fields";
import { metadataStatesQuery } from "@/common/features/browse/metadata-states";

describe("metadataDetailsFields", () => {
	test("projects the title's server aggregate watch status and progress alongside the default-list flag", () => {
		expect(metadataDetailsFields.split(",")).toContain("state.inDefaultList");
		expect(metadataDetailsFields.split(",")).toContain("state.status");
		expect(metadataDetailsFields.split(",")).toContain("state.progressPercent");
	});
});

describe("withWatchedState", () => {
	const details = {
		id: "meta-1",
		state: { inDefaultList: true, status: "in_progress", progressPercent: 25 },
	};

	test("optimistically sets the server aggregate status while preserving other fields", () => {
		expect(withWatchedState(details, true)).toEqual({
			id: "meta-1",
			state: { inDefaultList: true, status: "watched", progressPercent: null },
		});
		expect(withWatchedState(details, false)).toEqual({
			id: "meta-1",
			state: { inDefaultList: true, status: "unwatched", progressPercent: null },
		});
	});

	test("returns the same details when state is absent", () => {
		const withoutState: { id: string; state?: { status: string; progressPercent: number | null } } = { id: "meta-1" };
		expect(withWatchedState(withoutState, true)).toBe(withoutState);
		expect(withWatchedState(undefined, true)).toBeUndefined();
	});
});

describe("metadataStatesQuery", () => {
	test("requests only the ids and state fragment for the unique titles in a stable order", () => {
		expect(metadataStatesQuery(["meta-2", "meta-1", "meta-2"])).toEqual({
			metadataIds: "meta-1,meta-2",
			fields: "id",
			include: ["state"],
		});
		expect(metadataStatesQuery([])).toEqual({ metadataIds: "", fields: "id", include: ["state"] });
	});
});

describe("withMetadataStates", () => {
	const page = {
		page: 1,
		limit: 10,
		total: 2,
		totalPages: 1,
		hasMore: false,
		data: [
			{ id: "meta-1", title: "One", state: { inDefaultList: false, status: "unwatched", progressPercent: null } },
			{ id: "meta-2", title: "Two", state: { inDefaultList: true, status: "unwatched", progressPercent: null } },
		],
	};

	test("rewrites the matching title's inDefaultList and leaves every other row and field intact", () => {
		expect(withMetadataStates(page, "meta-1", true)).toEqual({
			...page,
			data: [{ id: "meta-1", title: "One", state: { inDefaultList: true, status: "unwatched", progressPercent: null } }, page.data[1]],
		});
	});

	test("returns the same page when nothing matches or the state is absent", () => {
		expect(withMetadataStates(page, "missing", true)).toBe(page);
		const withoutState = { data: [{ id: "meta-1", title: "One" }] };
		expect(withMetadataStates(withoutState, "meta-1", true)).toBe(withoutState);
		expect(withMetadataStates(undefined, "meta-1", true)).toBeUndefined();
	});
});
