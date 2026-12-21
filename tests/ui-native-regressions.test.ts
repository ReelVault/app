import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createElement } from "react";

import { findByType, renderTree } from "./helpers/react-tree.helper";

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
	KeyboardAvoidingView: "KeyboardAvoidingView",
	Modal: "Modal",
	Platform: { OS: "android" },
	Pressable: "Pressable",
	ScrollView: "ScrollView",
	StyleSheet: { create: (styles: Record<string, unknown>) => styles },
	Text: "Text",
	TextInput: "TextInput",
	View: "View",
	useWindowDimensions: () => ({ height: 800, width: 1200 }),
	useAnimatedValue: (value: number) => ({ current: value, stopAnimation: () => undefined }),
}));

await mock.module("react-native-safe-area-context", () => ({
	SafeAreaView: "SafeAreaView",
	useSafeAreaInsets: () => ({ bottom: 30, left: 10, right: 12, top: 40 }),
}));

const colors = {
	accent: "#0A84FF",
	border: "#333333",
	danger: "#FF453A",
	onDanger: "#FFFFFF",
	skeleton: "#2C2C2E",
	surface: "#111111",
	surfaceElevated: "#1C1C1E",
	textMuted: "#8E8E93",
	textPrimary: "#FFFFFF",
};

await mock.module("@/common/lib/theme-context", () => ({
	useTheme: () => ({ colors, preference: "dark", scheme: "dark" }),
}));

await mock.module("@/platforms/phone/ui/main-tab-bar", () => ({
	useTabBarVisible: () => false,
}));

const { AppTextInput } = await import("@/platforms/phone/ui/app-text-input");
const { Screen } = await import("@/platforms/phone/ui/screen");
const { TvDialog } = await import("@/platforms/tv/ui/tv-dialog");
const { TvPageShell } = await import("@/platforms/tv/ui/tv-page-shell");
const { tvMetrics } = await import("@/platforms/tv/ui/tokens");

describe("phone AppTextInput", () => {
	test("uses a minimum height and vertical padding so large font scales are not clipped", () => {
		const tree = renderTree(createElement(AppTextInput, { label: "Email", value: "a@b.c" }));
		const input = findByType(tree, "TextInput");
		expect(input).toBeDefined();
		const style = ((input?.props.style as Array<Record<string, unknown>> | undefined) ?? [])[0];
		expect(style?.minHeight).toBe(52);
		expect(style?.paddingVertical).toBe(8);
		expect(style?.height).toBeUndefined();
	});
});

describe("phone Screen keyboard avoidance", () => {
	test("uses padding behavior on Android edge-to-edge instead of height", () => {
		const tree = renderTree(Screen({ children: createElement("Child") }));
		const keyboardView = findByType(tree, "KeyboardAvoidingView");
		expect(keyboardView?.props.behavior).toBe("padding");
	});

	test("the source has no height behavior left", () => {
		const source = readFileSync(join(import.meta.dir, "..", "src/platforms/phone/ui/screen.tsx"), "utf8");
		expect(source).toContain('behavior="padding"');
		expect(source).not.toContain('behavior="height"');
		expect(source).not.toContain('android: "height"');
	});
});

describe("TV page shell and dialog insets", () => {
	test("TvPageShell reserves the bottom safe-area token", () => {
		const tree = renderTree(TvPageShell({ title: "Title", children: createElement("Body") }));
		const outer = findByType(tree, "View");
		expect((outer?.props.style as Record<string, unknown> | undefined)?.paddingBottom).toBe(tvMetrics.safeBottom);
	});

	test("TvDialog pads the modal content by the system insets", () => {
		const tree = renderTree(TvDialog({ title: "Dialog", onClose: () => undefined, children: createElement("Body") }));
		const modal = findByType(tree, "Modal");
		expect(modal?.props.statusBarTranslucent).toBe(true);
		const region = findByType(tree, "TvFocusRegion");
		expect(region?.props.style).toMatchObject({
			paddingTop: 40,
			paddingBottom: 30,
			paddingLeft: 48,
			paddingRight: 48,
		});
	});
});
