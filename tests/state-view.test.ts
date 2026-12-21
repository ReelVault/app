import { describe, expect, mock, test } from "bun:test";

import type { LucideIcon } from "lucide-react-native";
import { createElement, type ReactNode } from "react";

import { findByType, type RenderedNode, renderTree, requireByType, textContent } from "./helpers/react-tree.helper";

await mock.module("react-native", () => ({
	ActivityIndicator: "ActivityIndicator",
	Animated: { createAnimatedComponent: (component: unknown) => component, View: "AnimatedView" },
	Platform: { OS: "android" },
	Pressable: "Pressable",
	StyleSheet: { create: (styles: Record<string, unknown>) => styles },
	Text: "Text",
	View: "View",
}));

await mock.module("@/common/lib/theme-context", () => ({
	useTheme: () => ({
		colors: {
			accent: "#0A84FF",
			border: "#333333",
			danger: "#FF453A",
			onDanger: "#FFFFFF",
			skeleton: "#2C2C2E",
			surfaceElevated: "#1C1C1E",
			textMuted: "#8E8E93",
			textPrimary: "#FFFFFF",
		},
		preference: "dark",
		scheme: "dark",
	}),
}));

const { AppButton } = await import("@/platforms/phone/ui/app-button");
const { StateView } = await import("@/platforms/phone/ui/state-view");

const opaque = new Set<unknown>([AppButton]);

function TestIcon({ size, color }: { size?: number; color?: string }): ReactNode {
	return createElement("Icon", { size, color });
}

const icon = TestIcon as unknown as LucideIcon;

function renderStateView(props: Partial<Parameters<typeof StateView>[0]>): RenderedNode[] {
	return renderTree(createElement(StateView, { icon, title: "Title", ...props }), { opaque });
}

describe("StateView", () => {
	test("renders the muted state icon and the title", () => {
		const tree = renderStateView({ title: "Offline" });

		expect(findByType(tree, "Icon")?.props).toMatchObject({ color: "#8E8E93", size: 44 });
		expect(textContent(tree)).toBe("Offline");
	});

	test("renders the message when given and omits it otherwise", () => {
		expect(textContent(renderStateView({ message: "Check the network", title: "Offline" }))).toBe("OfflineCheck the network");
		expect(textContent(renderStateView({ title: "Offline" }))).toBe("Offline");
	});

	test("renders a tonal action when both a label and a handler are given, and calls the handler", () => {
		let actions = 0;
		const tree = renderStateView({
			actionLabel: "Retry",
			onAction: () => {
				actions += 1;
			},
		});

		const action = findByType(tree, AppButton);
		expect(action?.props.label).toBe("Retry");
		expect(action?.props.variant).toBe("tonal");
		(requireByType(tree, AppButton).props.onPress as () => void)();
		expect(actions).toBe(1);
	});

	test("renders no action without both a label and a handler", () => {
		expect(findByType(renderStateView({ actionLabel: "Retry" }), AppButton)).toBeUndefined();
		expect(findByType(renderStateView({ onAction: () => undefined }), AppButton)).toBeUndefined();
	});
});
