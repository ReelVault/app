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

describe("announcements and navigation roles", () => {
	test("both toast hosts expose a live region and announce through one hook on every platform", () => {
		for (const path of ["src/platforms/phone/ui/toast.tsx", "src/platforms/tv/ui/tv-toast.tsx"]) {
			const source = compactSource(path);

			expect(source).toContain("useToastAnnouncement(toast)");
			expect(source).toContain('accessibilityLiveRegion={toast.variant==="error"?"assertive":"polite"}');
			expect(source).toContain('accessibilityRole={toast.variant==="error"?"alert":"text"}');
		}
		const announcement = compactSource("src/common/ui/use-toast-announcement.ts");
		expect(announcement).toContain("AccessibilityInfo.announceForAccessibility(toast.message)");
		expect(announcement).not.toContain("Platform.OS");
	});

	test("the bottom bar items are navigation buttons, not tabs without a tablist", () => {
		const source = compactSource("src/platforms/phone/ui/main-tab-bar.tsx");

		expect(source).toContain('accessibilityRole="button"');
		expect(source).not.toContain('accessibilityRole="tab"');
	});

	test("TV screen titles expose a header role", () => {
		const screens = [
			"src/platforms/tv/ui/tv-page.tsx",
			"src/platforms/tv/ui/tv-page-shell.tsx",
			"src/platforms/tv/ui/tv-panels.tsx",
			"src/platforms/tv/ui/tv-dialog.tsx",
			"src/platforms/tv/ui/tv-grid-screen.tsx",
			"src/platforms/tv/screens/settings.tsx",
			"src/platforms/tv/screens/auth/login.tsx",
			"src/platforms/tv/screens/auth/register.tsx",
			"src/platforms/tv/screens/auth/quick-connect.tsx",
			"src/platforms/tv/screens/auth/profiles.tsx",
			"src/platforms/tv/screens/person/[id].tsx",
			"src/platforms/tv/screens/(main)/profile.tsx",
			"src/platforms/tv/screens/details/tv-details-hero.tsx",
			"src/platforms/tv/screens/insights.tsx",
			"src/platforms/tv/screens/home/tv-home-hero.tsx",
			"src/platforms/tv/screens/player/tv-player-controls.tsx",
			"src/platforms/tv/screens/player/tv-player-panel.tsx",
		];

		for (const path of screens) {
			expect({ path, hasHeader: compactSource(path).includes('accessibilityRole="header"') }).toEqual({ path, hasHeader: true });
		}
	});
});

describe("TV player accessibility", () => {
	test("the visual buttons and panel rows are labelled actionable elements", () => {
		const buttons = compactSource("src/platforms/tv/screens/player/tv-player-buttons.tsx");
		expect(buttons).toContain("accessible");
		expect(buttons).toContain('accessibilityRole="button"');
		expect(buttons).toContain("accessibilityLabel={accessibilityLabel??label}");
		expect(buttons).toContain("accessibilityLabel={label}");
		expect(buttons).not.toContain("accessibilityState");
		expect(buttons).toContain("accessibilityActions={ACTIVATE_ACTIONS}");
		expect(buttons).toContain('event.nativeEvent.actionName==="activate"');

		const panel = compactSource("src/platforms/tv/screens/player/tv-player-panel.tsx");
		expect(panel).toContain("accessible");
		expect(panel).toContain('accessibilityRole="button"');
		expect(panel).toContain("accessibilityLabel={label}");
		expect(panel).toContain("accessibilityState={pickerRowAccessibilityState(selected,disabled)}");
		expect(panel).toContain("accessibilityActions={panelRowActions}");
		expect(panel).toContain("onSelect={item.onSelect}");
	});

	test("the progress row is an adjustable control with seek actions", () => {
		const controls = compactSource("src/platforms/tv/screens/player/tv-player-controls.tsx");
		expect(controls).toContain('accessibilityRole="adjustable"');
		expect(controls).toContain(
			"accessibilityValue={{min:0,max:Math.round(shownDuration),now:Math.round(absolutePosition),text:positionLabel,}}",
		);
		expect(controls).toContain('constSEEK_ACTIONS=[{name:"increment"},{name:"decrement"}];');
		expect(controls).toContain("onSeek(SEEK_STEP_SECONDS)");
		expect(controls).toContain("onSeek(-SEEK_STEP_SECONDS)");
		expect(controls).toContain("onSeek={onSeekBy}");
		expect(controls).not.toContain("accessibilityState");
	});

	test("controls and prompts activate the shared virtual-focus action, and the empty surface is hidden", () => {
		const screen = compactSource("src/platforms/tv/screens/player/[mediaFileId].tsx");
		expect(screen).toContain("accessible={false}");
		expect(screen).toContain('importantForAccessibility="no"');
		expect(screen).toContain("onActivate={activateFocus}");
		expect(screen).toContain("onSeekBy={seekBy}");

		const controller = compactSource("src/platforms/tv/screens/player/use-tv-player-controller.ts");
		expect(controller).toContain("activateFocus,seekBy:accessibilitySeekBy");
		expect(controller).toContain("seekBy(deltaSeconds);releaseSeek();");

		const prompts = compactSource("src/platforms/tv/screens/player/tv-skip-button.tsx");
		expect(prompts).toContain("onActivate(TV_FOCUS.skip)");
		expect(prompts).toContain("onActivate(TV_FOCUS.promptNext)");
	});
});
