import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { resolveTvEmptyAction } from "@/platforms/tv/ui/tv-empty-action";

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("resolveTvEmptyAction", () => {
	test("uses the screen's own empty action when it provides one", () => {
		const provided = { label: "Home", onPress: () => undefined };
		const fallback = () => undefined;
		expect(resolveTvEmptyAction(provided, fallback, "Retry")).toBe(provided);
	});

	test("falls back to retry so an empty grid still has a focusable stop", () => {
		const retry = () => undefined;
		expect(resolveTvEmptyAction(undefined, retry, "Retry")).toEqual({ label: "Retry", onPress: retry });
	});

	test("returns undefined when there is neither an empty action nor a retry", () => {
		expect(resolveTvEmptyAction(undefined, undefined, "Retry")).toBeUndefined();
	});
});

describe("TV empty state wiring", () => {
	test("TvGridScreen resolves the fallback action for the empty list", () => {
		const source = compactSource("src/platforms/tv/ui/tv-grid-screen.tsx");
		expect(source).toContain("resolveTvEmptyAction(emptyAction,onRetry,t().retryButton())");
		expect(source).toContain("{!(failed||loading)&&resolvedEmptyAction!==undefined");
	});

	test("TvQueryStatus also offers a fallback retry action on an empty state", () => {
		const source = compactSource("src/platforms/tv/ui/tv-query-status.tsx");
		expect(source).toContain("resolveTvEmptyAction(undefined,onRetry,t().retryButton())");
		expect(source).toContain("!(loading||failed)&&emptyAction!==undefined");
	});

	test("the TV home empty state offers a focusable retry action", () => {
		const source = compactSource("src/platforms/tv/screens/(main)/home.tsx");
		expect(source).toContain("<TvHomeMessagetext={t().homeEmpty()}actionLabel={t().retryButton()}onAction={refreshAll}/>");
	});
});
