import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createElement } from "react";

import { findByType, renderTree, textContent } from "./helpers/react-tree.helper";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
}));

await mock.module("expo", () => ({
	requireNativeView: () => "TvFocusRegion",
}));

await mock.module("react-native", () => ({
	ActivityIndicator: "ActivityIndicator",
	Animated: { createAnimatedComponent: (component: unknown) => component, View: "AnimatedView" },
	Dimensions: { get: () => ({ height: 540, width: 960 }) },
	Platform: { OS: "android" },
	Pressable: "Pressable",
	StyleSheet: { create: (styles: Record<string, unknown>) => styles },
	Text: "Text",
	View: "View",
	useAnimatedValue: (value: number) => ({ current: value, stopAnimation: () => undefined }),
}));

const { TvButton } = await import("@/platforms/tv/ui/tv-button");
const { TvFocusable } = await import("@/platforms/tv/ui/tv-focusable");

const opaque = new Set<unknown>([TvFocusable]);

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("TvButton loading state", () => {
	test("shows a spinner instead of the label, disables presses and exposes busy state", () => {
		const tree = renderTree(createElement(TvButton, { label: "Save", loading: true, onPress: () => undefined }), { opaque });
		const focusable = findByType(tree, TvFocusable);

		expect(focusable?.props.disabled).toBe(true);
		expect(focusable?.props.accessibilityLabel).toBe("Save");
		expect(focusable?.props.accessibilityState).toEqual({ busy: true });

		const childRenderer = focusable?.props.children as (state: { focused: boolean }) => unknown;
		const content = renderTree(childRenderer({ focused: false }) as ReturnType<typeof createElement>);
		expect(findByType(content, "ActivityIndicator")).toBeDefined();
		expect(textContent(content)).not.toContain("Save");
	});

	test("keeps rendering the icon and label when not loading", () => {
		const tree = renderTree(createElement(TvButton, { label: "Save", onPress: () => undefined }), { opaque });
		const focusable = findByType(tree, TvFocusable);

		expect(focusable?.props.disabled).toBeUndefined();
		expect(focusable?.props.accessibilityState).toBeUndefined();
		const childRenderer = focusable?.props.children as (state: { focused: boolean }) => unknown;
		const content = renderTree(childRenderer({ focused: false }) as ReturnType<typeof createElement>);
		expect(textContent(content)).toBe("Save");
		expect(findByType(content, "ActivityIndicator")).toBeUndefined();
	});

	test("the TV security and auth actions pass their pending state to the button", () => {
		const security = compactSource("src/platforms/tv/screens/security.tsx");
		expect(security).toContain("loading={changePassword.isPending}");
		expect(security).toContain("loading={revokeOthers.isPending}");
		expect(security).toContain("loading={busy}");
		expect(compactSource("src/platforms/tv/screens/auth/login.tsx")).toContain("loading={serverConnecting}");
		expect(compactSource("src/platforms/tv/screens/auth/register.tsx")).toContain("loading={loading}");
	});
});
