import { describe, expect, test } from "bun:test";
import {
	type OfflineCopy,
	parseOfflineIndex,
	serializeOfflineIndex,
	withOfflineCopy,
	withoutOfflineCopy,
} from "@/features/downloads/offline-index";

const movie: OfflineCopy = { jobId: "job-1", title: "Heat.mkv", quality: "1080p" };
const episode: OfflineCopy = { jobId: "job-2", title: "Severance S01E01", quality: "720p" };

describe("parseOfflineIndex", () => {
	test("returns no copies when nothing was stored", () => {
		expect(parseOfflineIndex(undefined)).toEqual([]);
	});

	test("returns no copies for corrupt or non-array content", () => {
		expect(parseOfflineIndex("{not json")).toEqual([]);
		expect(parseOfflineIndex('{"jobId":"job-1"}')).toEqual([]);
	});

	test("drops entries that lack a string jobId, title or quality", () => {
		const raw = JSON.stringify([movie, { jobId: "job-3", title: "No quality" }, 7, null]);
		expect(parseOfflineIndex(raw)).toEqual([movie]);
	});

	test("round-trips a stored index", () => {
		expect(parseOfflineIndex(serializeOfflineIndex([movie, episode]))).toEqual([movie, episode]);
	});
});

describe("withOfflineCopy", () => {
	test("appends a new copy", () => {
		expect(withOfflineCopy([movie], episode)).toEqual([movie, episode]);
	});

	test("replaces the copy that has the same job id", () => {
		const remux: OfflineCopy = { jobId: "job-1", title: "Heat (remux).mkv", quality: "2160p" };
		expect(withOfflineCopy([movie, episode], remux)).toEqual([episode, remux]);
	});
});

describe("withoutOfflineCopy", () => {
	test("removes only the copy with that job id", () => {
		expect(withoutOfflineCopy([movie, episode], "job-1")).toEqual([episode]);
	});

	test("leaves the index unchanged for an unknown job id", () => {
		expect(withoutOfflineCopy([movie], "job-9")).toEqual([movie]);
	});
});
