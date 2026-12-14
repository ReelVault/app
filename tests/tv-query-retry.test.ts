import { describe, expect, test } from "bun:test";
import {
	type QueryRetryLatchInput,
	retryLatchAfter,
	retryResetKeyWithIdentity,
	retryVisibleAfterFailure,
} from "@/platforms/tv/ui/tv-query-retry";

function render(input: Omit<QueryRetryLatchInput, "failedBefore">, failedBefore: boolean): { visible: boolean; failedBefore: boolean } {
	const full = { ...input, failedBefore };
	return { visible: retryVisibleAfterFailure(full), failedBefore: retryLatchAfter(full) };
}

describe("retryVisibleAfterFailure", () => {
	test("a first load shows no retry", () => {
		expect(render({ loading: true, failed: false }, false)).toEqual({ visible: false, failedBefore: false });
	});

	test("a failed load shows the retry and latches the failure", () => {
		expect(render({ loading: false, failed: true }, false)).toEqual({ visible: true, failedBefore: true });
	});

	test("the refetch after a failure keeps the retry visible while loading again", () => {
		// React Query resets a query with no data to pending on refetch: loading true, failed false.
		// The latch from the failure is the only signal that this loading is a retry, not a first load.
		expect(render({ loading: true, failed: false }, true)).toEqual({ visible: true, failedBefore: true });
	});

	test("a settled success clears the latch and hides the retry", () => {
		expect(render({ loading: false, failed: false }, true)).toEqual({ visible: false, failedBefore: false });
	});

	test("a settled empty result shows no retry", () => {
		expect(render({ loading: false, failed: false }, false)).toEqual({ visible: false, failedBefore: false });
	});

	test("a failure that arrives while still loading shows the retry", () => {
		expect(render({ loading: true, failed: true }, false)).toEqual({ visible: true, failedBefore: true });
	});

	test("the full sequence first load, failure, refetch, success ends unlatched", () => {
		let failedBefore = false;
		const visible: boolean[] = [];
		for (const step of [
			{ loading: true, failed: false },
			{ loading: false, failed: true },
			{ loading: true, failed: false },
			{ loading: false, failed: false },
		] as const) {
			const result = render(step, failedBefore);
			visible.push(result.visible);
			failedBefore = result.failedBefore;
		}
		expect(visible).toEqual([false, true, true, false]);
		expect(failedBefore).toBe(false);
	});

	test("a second failure after a success latches again", () => {
		const afterSuccess = render({ loading: false, failed: false }, true);
		expect(render({ loading: false, failed: true }, afterSuccess.failedBefore)).toEqual({ visible: true, failedBefore: true });
	});

	test("a query identity change drops the latch left by the previous query", () => {
		const failed = render({ loading: false, failed: true }, false);
		expect(failed.failedBefore).toBe(true);
		// A new filter starts its first load: loading, not failed, and the old failure is not its retry.
		expect(render({ loading: true, failed: false, resetKeyChanged: true }, failed.failedBefore)).toEqual({
			visible: false,
			failedBefore: false,
		});
	});

	test("a refetch of the same query keeps the retry visible", () => {
		const failed = render({ loading: false, failed: true }, false);
		expect(render({ loading: true, failed: false, resetKeyChanged: false }, failed.failedBefore)).toEqual({
			visible: true,
			failedBefore: true,
		});
	});

	test("a failure of the new query after an identity change latches again", () => {
		const reset = render({ loading: true, failed: false, resetKeyChanged: true }, true);
		expect(render({ loading: false, failed: true }, reset.failedBefore)).toEqual({ visible: true, failedBefore: true });
	});

	test("a list footer keeps its retry mounted while the next-page retry refetch is in flight", () => {
		// Notifications, filmography, search and downloads footers: the failed next page latches
		// the retry, and pressing it refetches with fetching-next-page back on.
		let failedBefore = false;
		const visible: boolean[] = [];
		for (const step of [
			{ loading: false, failed: false },
			{ loading: true, failed: false },
			{ loading: false, failed: true },
			{ loading: true, failed: false },
			{ loading: false, failed: false },
		] as const) {
			const result = render(step, failedBefore);
			visible.push(result.visible);
			failedBefore = result.failedBefore;
		}
		expect(visible).toEqual([false, false, true, true, false]);
	});

	test("the downloads stale retry stays mounted through its refetch of the loaded pages", () => {
		// The downloads retry refetches in place (fetching, not fetching-next-page), so the latch
		// follows the general fetching signal while the raw error clears during the refetch.
		let failedBefore = false;
		const visible: boolean[] = [];
		for (const step of [
			{ loading: false, failed: true },
			{ loading: true, failed: false },
			{ loading: false, failed: true },
			{ loading: true, failed: false },
			{ loading: false, failed: false },
		] as const) {
			const result = render(step, failedBefore);
			visible.push(result.visible);
			failedBefore = result.failedBefore;
		}
		expect(visible).toEqual([true, true, true, true, false]);
	});

	test("the identity-scoped reset key is stable for one identity's query and differs across servers and profiles", () => {
		expect(retryResetKeyWithIdentity("http://a:1", "profile-a", "a")).toBe(retryResetKeyWithIdentity("http://a:1", "profile-a", "a"));
		expect(retryResetKeyWithIdentity("http://a:1", "profile-a", "a")).not.toBe(retryResetKeyWithIdentity("http://b:2", "profile-a", "a"));
		expect(retryResetKeyWithIdentity("http://a:1", "profile-a", "a")).not.toBe(retryResetKeyWithIdentity("http://a:1", "profile-b", "a"));
		expect(retryResetKeyWithIdentity("http://a:1", undefined)).not.toBe(retryResetKeyWithIdentity(undefined, undefined));
		expect(retryResetKeyWithIdentity(undefined, "profile-a", "a")).toBe(retryResetKeyWithIdentity(undefined, "profile-a", "a"));
		expect(retryResetKeyWithIdentity("http://a:1", undefined, "a")).not.toBe(retryResetKeyWithIdentity("http://a:1", "profile-a", "a"));
	});

	test("a server switch drops the latch left by the previous server's failure", () => {
		// After switching servers the same query key loads from the new server: its first load is
		// not a retry of the old server's failure, even though the screen stayed mounted.
		const failed = render({ loading: false, failed: true }, false);
		const before = retryResetKeyWithIdentity("http://a:1", "profile-a", "browse");
		const after = retryResetKeyWithIdentity("http://b:2", "profile-a", "browse");
		expect(render({ loading: true, failed: false, resetKeyChanged: before !== after }, failed.failedBefore)).toEqual({
			visible: false,
			failedBefore: false,
		});
		// The same server refetching keeps its latched retry.
		const sameServer = retryResetKeyWithIdentity("http://a:1", "profile-a", "browse");
		expect(render({ loading: true, failed: false, resetKeyChanged: before !== sameServer }, failed.failedBefore)).toEqual({
			visible: true,
			failedBefore: true,
		});
	});

	test("a profile switch drops the latch left by the previous profile's failure", () => {
		// selectProfile clears the query cache at the same server URL, so a frozen screen below the
		// stack unfreezes into the new profile's first load: loading, not failed, and the old
		// profile's failure is not its retry.
		const failed = render({ loading: false, failed: true }, false);
		const before = retryResetKeyWithIdentity("http://a:1", "profile-a", "browse");
		const after = retryResetKeyWithIdentity("http://a:1", "profile-b", "browse");
		expect(render({ loading: true, failed: false, resetKeyChanged: before !== after }, failed.failedBefore)).toEqual({
			visible: false,
			failedBefore: false,
		});
		// The same profile refetching keeps its latched retry.
		const sameProfile = retryResetKeyWithIdentity("http://a:1", "profile-a", "browse");
		expect(render({ loading: true, failed: false, resetKeyChanged: before !== sameProfile }, failed.failedBefore)).toEqual({
			visible: true,
			failedBefore: true,
		});
	});

	test("a collections filter change drops the latch left by the previous filter's failure", () => {
		// The collections screen resets on its debounced, trimmed filter text: "a" failing must not
		// light the retry during the first load of "ab", and surrounding spaces change no query.
		const server = "http://a:1";
		const keyFor = (debounced: string): string => retryResetKeyWithIdentity(server, "profile-a", debounced.trim());
		expect(keyFor(" a ")).toBe(keyFor("a"));
		expect(keyFor("ab")).not.toBe(keyFor("a"));
		const failed = render({ loading: false, failed: true }, false);
		expect(render({ loading: true, failed: false, resetKeyChanged: keyFor("a") !== keyFor("ab") }, failed.failedBefore)).toEqual({
			visible: false,
			failedBefore: false,
		});
	});

	test("the identity change sequence ends unlatched once the new query settles", () => {
		let failedBefore = false;
		const visible: boolean[] = [];
		for (const step of [
			{ loading: false, failed: true },
			{ loading: true, failed: false, resetKeyChanged: true },
			{ loading: false, failed: false },
		] as const) {
			const result = render(step, failedBefore);
			visible.push(result.visible);
			failedBefore = result.failedBefore;
		}
		expect(visible).toEqual([true, false, false]);
		expect(failedBefore).toBe(false);
	});
});
