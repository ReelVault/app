import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// React Native cannot be loaded under bun test (its entry is Flow-typed) and the repo has no
// component renderer, so the accessibility mappings of the primitives are pinned at the source,
// the same way push-link.test.ts pins the route table. Removing a mapping fails here.
function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("TV accessibility states", () => {
	test("TvListRow exposes selected, and checked together with selected for toggles", () => {
		const source = compactSource("src/platforms/tv/ui/tv-list-row.tsx");

		expect(source).toContain("accessibilityState={toggle===undefined?{selected}:{checked:toggle,selected}}");
	});

	test("TvActionPill exposes its active flag as selected", () => {
		const source = compactSource("src/platforms/tv/ui/tv-action-pill.tsx");

		expect(source).toContain("accessibilityState={{selected:active}}");
	});

	test("the selected chip is exposed in the chip rail and the sort chips", () => {
		expect(compactSource("src/platforms/tv/screens/browse/tv-chip-rail.tsx")).toContain(
			"accessibilityState={{selected:item.value===value}}",
		);
		expect(compactSource("src/platforms/tv/ui/tv-grid-screen.tsx")).toContain("accessibilityState={{selected:option.value===value}}");
		// Both chips reach TvFocusable through TvButton, so its spread onto TvFocusable
		// is the middle link that carries accessibilityState; pinning only the ends
		// would let an explicit prop list in TvButton drop the state silently.
		expect(compactSource("src/platforms/tv/ui/tv-button.tsx")).toContain(
			"<TvFocusablering={false}scale={1.06}borderRadius={999}{...props}>",
		);
	});

	test("TvFocusable announces the logical disabled state while keeping the native control enabled under focus", () => {
		const source = compactSource("src/platforms/tv/ui/tv-focusable.tsx");

		expect(source).toContain("{...accessibilityState,disabled}");
		expect(source).toContain("disabled={nativeDisabled}");
		expect(source).toContain("accessibilityState={mergedAccessibilityState}");
	});
});

describe("text field labels", () => {
	test("both text field primitives pass their visible label as the accessibility label", () => {
		expect(compactSource("src/platforms/tv/ui/tv-text-field.tsx")).toContain("accessibilityLabel={accessibilityLabel??label}");
		expect(compactSource("src/platforms/phone/ui/app-text-input.tsx")).toContain("accessibilityLabel={accessibilityLabel??label}");
	});
});

describe("phone accessibility states and labels", () => {
	test("the dialog backdrop is a labelled close button beside the card instead of wrapping its controls", () => {
		const source = compactSource("src/platforms/phone/ui/dialog.tsx");

		expect(source).toContain("accessibilityLabel={t().dialogClose()}");
		expect(source).toContain("/><Viewstyle={[styles.card");
		expect(source).not.toContain("</AppPressable>");
	});

	test("the pager dots expose the active page as selected", () => {
		expect(compactSource("src/platforms/phone/ui/pager-dots.tsx")).toContain("accessibilityState={{selected:active}}");
	});
});
