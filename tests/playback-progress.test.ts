import { describe, expect, test } from "bun:test";
import { NetworkError } from "@reelvault/sdk/client";
import type { PlaybackProgressOperationPayload } from "@/common/api/mutation-outbox";
import {
	type PlaybackProgressBody,
	type SavePlaybackProgressDeps,
	savePlaybackProgressWithOutbox,
} from "@/common/features/player/playback-progress";

const transient = (): boolean => true;
const definitive = (): boolean => false;

interface SavedCall {
	mediaFileId: string;
	body: PlaybackProgressBody;
}

interface QueuedCall {
	payload: PlaybackProgressOperationPayload;
	owner: string;
}

function createDeps(overrides: Partial<SavePlaybackProgressDeps> = {}): {
	deps: SavePlaybackProgressDeps;
	saved: SavedCall[];
	queued: QueuedCall[];
	events: string[];
} {
	const saved: SavedCall[] = [];
	const queued: QueuedCall[] = [];
	const events: string[] = [];
	const deps: SavePlaybackProgressDeps = {
		currentOutboxOwner: () => {
			events.push("owner");
			return "http://server#profile-1";
		},
		updatePlaybackProgress: (mediaFileId, body) => {
			events.push("update");
			saved.push({ mediaFileId, body });
			return Promise.resolve();
		},
		queuePlaybackProgress: (payload, owner) => {
			events.push("queue");
			queued.push({ payload, owner });
			return Promise.resolve(undefined);
		},
		isTransientMutationError: transient,
		...overrides,
	};
	return { deps, saved, queued, events };
}

describe("savePlaybackProgressWithOutbox", () => {
	test("a successful save snapshots the owner, updates the server and queues nothing", async () => {
		const { deps, saved, queued, events } = createDeps();

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 42 });

		expect(saved).toEqual([{ mediaFileId: "file-1", body: { position: 42 } }]);
		expect(queued).toEqual([]);
		expect(events).toEqual(["owner", "update"]);
	});

	test("a transient failure queues the position under the owner snapshotted before the attempt", async () => {
		let owner = "http://server#profile-1";
		const queued: QueuedCall[] = [];
		const deps: SavePlaybackProgressDeps = {
			currentOutboxOwner: () => owner,
			updatePlaybackProgress: () => {
				owner = "http://server#profile-2";
				return Promise.reject(new Error("offline"));
			},
			queuePlaybackProgress: (payload, queuedOwner) => {
				queued.push({ payload, owner: queuedOwner });
				return Promise.resolve(undefined);
			},
			isTransientMutationError: transient,
		};

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 42, audioStreamIndex: 2, subtitleId: null });

		expect(queued).toEqual([
			{
				payload: { mediaFileId: "file-1", position: 42, audioStreamIndex: 2, subtitleId: null },
				owner: "http://server#profile-1",
			},
		]);
	});

	test("a transient failure without stream preferences queues only the position", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("offline")),
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 });

		expect(queued).toEqual([{ payload: { mediaFileId: "file-1", position: 7 }, owner: "http://server#profile-1" }]);
	});

	test("a null audio index is left out of the queued payload while a null subtitle choice is kept", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("offline")),
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 7, audioStreamIndex: null, subtitleId: null });

		expect(queued).toEqual([{ payload: { mediaFileId: "file-1", position: 7, subtitleId: null }, owner: "http://server#profile-1" }]);
	});

	test("a transient failure without a numeric position queues nothing", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("offline")),
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: null });

		expect(queued).toEqual([]);
	});

	test("a definitive refusal is dropped and never rejects", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("rejected")),
			isTransientMutationError: definitive,
		});

		await expect(savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 })).resolves.toBeUndefined();
		expect(queued).toEqual([]);
	});

	test("a failing outbox write is swallowed", async () => {
		const { deps } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new Error("offline")),
			queuePlaybackProgress: () => Promise.reject(new Error("store unavailable")),
		});

		await expect(savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 })).resolves.toBeUndefined();
	});

	test("the default classifier queues a network failure for replay", async () => {
		const { deps, queued } = createDeps({
			updatePlaybackProgress: () => Promise.reject(new NetworkError("offline", "http://server")),
			isTransientMutationError: undefined,
		});

		await savePlaybackProgressWithOutbox(deps, "file-1", { position: 7 });

		expect(queued).toEqual([{ payload: { mediaFileId: "file-1", position: 7 }, owner: "http://server#profile-1" }]);
	});
});
