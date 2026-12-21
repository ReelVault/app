import { describe, expect, mock, test } from "bun:test";

import type { LucideIcon } from "lucide-react-native";
import { createElement, type ReactNode } from "react";

import { findAll, findByType, type RenderedNode, renderTree, textContent } from "./helpers/react-tree.helper";

await mock.module("expo", () => ({
	requireNativeView: () => "TvFocusRegion",
}));

await mock.module("react-native-safe-area-context", () => ({
	useSafeAreaInsets: () => ({ bottom: 0, left: 0, right: 0, top: 0 }),
}));

await mock.module("react-native", () => ({
	ActivityIndicator: "ActivityIndicator",
	Animated: { createAnimatedComponent: (component: unknown) => component, View: "AnimatedView" },
	Dimensions: { get: () => ({ height: 540, width: 960 }) },
	Modal: "Modal",
	Platform: { OS: "android" },
	Pressable: "Pressable",
	StyleSheet: { create: (styles: Record<string, unknown>) => styles },
	Text: "Text",
	View: "View",
	useAnimatedValue: (value: number) => ({ current: value, stopAnimation: () => undefined }),
}));

const { TvButton } = await import("@/platforms/tv/ui/tv-button");
const { TvStatePanel } = await import("@/platforms/tv/ui/tv-panels");

const opaque = new Set<unknown>([TvButton]);

function TestIcon({ size, color }: { size?: number; color?: string }): ReactNode {
	return createElement("Icon", { size, color });
}

const icon = TestIcon as unknown as LucideIcon;

function renderStatePanel(
	props: Partial<Omit<Parameters<typeof TvStatePanel>[0], "children">> = {},
	children: ReactNode = null,
): RenderedNode[] {
	return renderTree(TvStatePanel({ icon, message: "Message", title: "Title", ...props, children }), { opaque });
}

describe("TvStatePanel", () => {
	test("renders the state icon, a header title and the message", () => {
		const tree = renderStatePanel({ icon, message: "Check the network", title: "Can't reach the server" });

		expect(findByType(tree, "Icon")?.props.size).toBe(52);
		const header = findAll(tree, (element) => element.type === "Text" && element.props.accessibilityRole === "header")[0];
		expect(textContent(header?.children ?? [])).toBe("Can't reach the server");
		expect(textContent(tree)).toContain("Check the network");
	});

	test("renders its children as the panel actions", () => {
		const press = () => undefined;
		const tree = renderStatePanel({}, createElement(TvButton, { label: "Retry", onPress: press }));

		const action = findByType(tree, TvButton);
		expect(action?.props.label).toBe("Retry");
		expect(action?.props.onPress).toBe(press);
	});
});
