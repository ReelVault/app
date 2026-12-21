import { describe, expect, test } from "bun:test";

import { backOr } from "@/common/lib/back-or";

function fakeRouter(canGoBack: boolean) {
	const calls: string[] = [];
	return {
		calls,
		router: {
			canGoBack: () => canGoBack,
			back: () => calls.push("back"),
			replace: (href: string) => calls.push(`replace:${href}`),
		},
	};
}

describe("backOr", () => {
	test("goes back when history exists", () => {
		const { calls, router } = fakeRouter(true);
		backOr(router, "/(main)/home");
		expect(calls).toEqual(["back"]);
	});

	test("replaces with the fallback on a cold-linked screen", () => {
		const { calls, router } = fakeRouter(false);
		backOr(router, "/(main)/home");
		expect(calls).toEqual(["replace:/(main)/home"]);
	});
});
