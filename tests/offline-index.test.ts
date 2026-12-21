import { describe, expect, test } from "bun:test";

import {
	isSafeOfflineJobId,
	type OfflineCopy,
	offlineFileName,
	offlineJobIdFromFileName,
	offlinePositionKey,
	offlineRecoveryJobIds,
	orphanedOfflineFileNames,
	ownedOfflineCopies,
	parseOfflineIndex,
	parseOfflinePosition,
	replacedOfflineFileName,
	restoreOfflinePosition,
	serializeOfflineIndex,
	temporaryOfflineFileName,
	withOfflineCopy,
	withoutOfflineCopy,
} from "@/common/features/downloads/offline-index";

import { arrayOf, checkProperty, custom } from "./helpers/property.helper";

const movie: OfflineCopy = { jobId: "job-1", title: "Heat.mkv", quality: "1080p" };
const episode: OfflineCopy = { jobId: "job-2", title: "Severance S01E01", quality: "720p" };

describe("parseOfflineIndex", () => {
	test("returns no copies and is not corrupt when nothing was stored", () => {
		expect(parseOfflineIndex(undefined)).toEqual({ copies: [], corrupt: false });
	});

	test("returns no copies and flags corrupt or non-array content as corrupt", () => {
		expect(parseOfflineIndex("{not json")).toEqual({ copies: [], corrupt: true });
		expect(parseOfflineIndex('{"jobId":"job-1"}')).toEqual({ copies: [], corrupt: true });
	});

	test("keeps complete entries, drops entries that lack a string jobId, title or quality, and flags the index corrupt", () => {
		const raw = JSON.stringify([movie, { jobId: "job-3", title: "No quality" }, 7, null]);
		expect(parseOfflineIndex(raw)).toEqual({ copies: [movie], corrupt: true });
	});

	test("round-trips a stored index without flagging it corrupt", () => {
		expect(parseOfflineIndex(serializeOfflineIndex([movie, episode]))).toEqual({ copies: [movie, episode], corrupt: false });
		expect(parseOfflineIndex(serializeOfflineIndex([]))).toEqual({ copies: [], corrupt: false });
	});

	test("a copy with a media file id round-trips, and copies saved before it stay valid", () => {
		const withMedia: OfflineCopy = { jobId: "job-3", title: "Heat.mkv", quality: "1080p", mediaFileId: "file-1" };
		expect(parseOfflineIndex(serializeOfflineIndex([withMedia, movie]))).toEqual({ copies: [withMedia, movie], corrupt: false });
	});

	test("a copy with an owner round-trips, and copies saved before it stay valid", () => {
		const withOwner: OfflineCopy = {
			jobId: "job-4",
			title: "Heat.mkv",
			quality: "1080p",
			mediaFileId: "file-1",
			owner: "http://192.168.1.10:3030#profile-1",
		};
		expect(parseOfflineIndex(serializeOfflineIndex([withOwner, movie]))).toEqual({ copies: [withOwner, movie], corrupt: false });
	});

	test("an entry with a malformed owner is dropped and flags the index corrupt", () => {
		const raw = JSON.stringify([{ ...movie, owner: 7 }]);
		expect(parseOfflineIndex(raw)).toEqual({ copies: [], corrupt: true });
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

describe("orphanedOfflineFileNames", () => {
	test("keeps saved files of indexed copies", () => {
		expect(orphanedOfflineFileNames([offlineFileName("job-1"), offlineFileName("job-2")], [movie], new Set())).toEqual([
			offlineFileName("job-2"),
		]);
	});

	test("sweeps temp files from interrupted saves and unknown files", () => {
		const names = [temporaryOfflineFileName("job-1"), ".tmp-other.mp4", "stray.txt", temporaryOfflineFileName("job-9")];

		expect(orphanedOfflineFileNames(names, [movie], new Set())).toEqual(names);
	});

	test("keeps temp and replaced files of a running download", () => {
		const names = [temporaryOfflineFileName("job-1"), replacedOfflineFileName("job-1")];

		expect(orphanedOfflineFileNames(names, [movie], new Set(["job-1"]))).toEqual([]);
	});

	test("keeps the saved file a running download has landed but not indexed yet", () => {
		// The download moves its temp file to the saved name before the index write; a sweep
		// in that window must not take the completed file for an orphan.
		const names = [offlineFileName("job-1")];

		expect(orphanedOfflineFileNames(names, [], new Set(["job-1"]))).toEqual([]);
		// Once the job stops running an unindexed saved file is an orphan again.
		expect(orphanedOfflineFileNames(names, [], new Set())).toEqual(names);
	});

	test("keeps the replaced copy only while the saved file is missing", () => {
		const replaced = replacedOfflineFileName("job-1");

		expect(orphanedOfflineFileNames([replaced], [movie], new Set())).toEqual([]);
		expect(orphanedOfflineFileNames([offlineFileName("job-1"), replaced], [movie], new Set())).toEqual([replaced]);
		expect(orphanedOfflineFileNames([replaced], [], new Set())).toEqual([replaced]);
	});
});

describe("offlineJobIdFromFileName", () => {
	test("inverts the saved, temporary and replaced file names", () => {
		expect(offlineJobIdFromFileName(offlineFileName("job-1"))).toBe("job-1");
		expect(offlineJobIdFromFileName(temporaryOfflineFileName("job-1"))).toBe("job-1");
		expect(offlineJobIdFromFileName(replacedOfflineFileName("job-1"))).toBe("job-1");
	});

	test("rejects names no offline builder produces", () => {
		expect(offlineJobIdFromFileName("stray.txt")).toBeUndefined();
		expect(offlineJobIdFromFileName(".mp4")).toBeUndefined();
		expect(offlineJobIdFromFileName(".tmp-.mp4")).toBeUndefined();
		expect(offlineJobIdFromFileName("a/b.mp4")).toBeUndefined();
		expect(offlineJobIdFromFileName("job-1.mp4.bak")).toBeUndefined();
	});
});

describe("offlineRecoveryJobIds", () => {
	test("restores an indexed copy whose saved file is gone but whose replaced copy survived", () => {
		expect(offlineRecoveryJobIds([replacedOfflineFileName("job-1")], [movie], new Set())).toEqual(["job-1"]);
	});

	test("leaves a copy that is still downloading alone", () => {
		expect(offlineRecoveryJobIds([replacedOfflineFileName("job-1")], [movie], new Set(["job-1"]))).toEqual([]);
	});

	test("does not restore when the saved file is present or the replaced copy is missing", () => {
		expect(offlineRecoveryJobIds([offlineFileName("job-1"), replacedOfflineFileName("job-1")], [movie], new Set())).toEqual([]);
		expect(offlineRecoveryJobIds([], [movie], new Set())).toEqual([]);
		expect(offlineRecoveryJobIds([temporaryOfflineFileName("job-1")], [movie], new Set())).toEqual([]);
	});

	test("does not restore a copy that is not indexed", () => {
		expect(offlineRecoveryJobIds([replacedOfflineFileName("job-9")], [movie], new Set())).toEqual([]);
	});
});

describe("isSafeOfflineJobId", () => {
	test("accepts plain job ids", () => {
		expect(isSafeOfflineJobId("job-1")).toBe(true);
		expect(isSafeOfflineJobId("9f1c2a44-1234-4abc-9def-0123456789ab")).toBe(true);
	});

	test("rejects empty ids and anything that could leave the offline directory", () => {
		expect(isSafeOfflineJobId("")).toBe(false);
		expect(isSafeOfflineJobId(".")).toBe(false);
		expect(isSafeOfflineJobId("..")).toBe(false);
		expect(isSafeOfflineJobId("../job-1")).toBe(false);
		expect(isSafeOfflineJobId("a/b")).toBe(false);
		expect(isSafeOfflineJobId("a\\b")).toBe(false);
		expect(isSafeOfflineJobId("a\0b")).toBe(false);
	});
});

describe("offline playback position", () => {
	test("the position key is namespaced per job", () => {
		expect(offlinePositionKey("job-1")).toBe("offline-player.position.job-1");
	});

	test("only a positive finite stored position parses", () => {
		expect(parseOfflinePosition("42.5")).toBe(42.5);
		expect(parseOfflinePosition(undefined)).toBeUndefined();
		expect(parseOfflinePosition("")).toBeUndefined();
		expect(parseOfflinePosition("0")).toBeUndefined();
		expect(parseOfflinePosition("-3")).toBeUndefined();
		expect(parseOfflinePosition("NaN")).toBeUndefined();
		expect(parseOfflinePosition("Infinity")).toBeUndefined();
	});

	test("a saved position resumes only inside the media", () => {
		expect(restoreOfflinePosition(120, 3600)).toBe(120);
		expect(restoreOfflinePosition(undefined, 3600)).toBe(0);
		expect(restoreOfflinePosition(3600, 3600)).toBe(0);
		expect(restoreOfflinePosition(7200, 3600)).toBe(0);
		expect(restoreOfflinePosition(120, 0)).toBe(120);
	});
});

describe("ownedOfflineCopies", () => {
	const OWNER = "http://192.168.1.10:3030#profile-a";
	const mine: OfflineCopy = { ...movie, owner: OWNER };
	const theirs: OfflineCopy = { ...episode, owner: "http://192.168.1.10:3030#profile-b" };
	const legacy = { jobId: "job-3", title: "Old.mkv", quality: "480p" };

	test("keeps the active identity's copies and hides another profile's", () => {
		expect(ownedOfflineCopies([mine, theirs], OWNER)).toEqual([mine]);
	});

	test("keeps copies saved before the owner was recorded, attributed to the active identity", () => {
		expect(ownedOfflineCopies([legacy, theirs], OWNER)).toEqual([legacy]);
	});

	test("another server hides everything this server saved", () => {
		expect(ownedOfflineCopies([mine, legacy], "http://192.168.1.11:3030#profile-a")).toEqual([legacy]);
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
				expect(parseOfflineIndex(serializeOfflineIndex(copies))).toEqual({ copies, corrupt: false });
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
