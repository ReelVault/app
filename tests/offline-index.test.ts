import { describe, expect, test } from "bun:test";
import {
	type OfflineCopy,
	parseOfflineIndex,
	serializeOfflineIndex,
	withOfflineCopy,
	withoutOfflineCopy,
} from "@/common/features/downloads/offline-index";
import { arrayOf, checkProperty, custom } from "./helpers/property.helper";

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

describe("offline index properties", () => {
	const QUALITIES = ["480p", "720p", "1080p", "2160p"];
	const copy = custom((random) => ({
		jobId: `job-${Math.floor(random() * 5)}`,
		title: `title-${Math.floor(random() * 100)}`,
		quality: QUALITIES[Math.floor(random() * QUALITIES.length)] ?? "480p",
	}));

	test("a stored index parses back to the same copies", () => {
		checkProperty(
			arrayOf(copy),
			(copies) => {
				expect(parseOfflineIndex(serializeOfflineIndex(copies))).toEqual(copies);
			},
			{ runs: 200, seed: 0x4f46464c },
		);
	});

	test("withOfflineCopy is idempotent and withoutOfflineCopy removes exactly that copy", () => {
		checkProperty(
			custom((random) => ({ copies: arrayOf(copy, { maxLength: 5 }).generate(random), added: copy.generate(random) })),
			({ copies, added }) => {
				const once = withOfflineCopy(copies, added);
				expect(withOfflineCopy(once, added)).toEqual(once);
				expect(withoutOfflineCopy(once, added.jobId)).toEqual(copies.filter((entry) => entry.jobId !== added.jobId));
			},
			{ runs: 200, seed: 0x4a4f4253 },
		);
	});
});
