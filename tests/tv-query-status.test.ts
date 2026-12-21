import { describe, expect, mock, test } from "bun:test";

import { createElement } from "react";

import { findByType, type RenderedNode, renderTree, requireByType, textContent } from "./helpers/react-tree.helper";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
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

await mock.module("@/common/features/browse/hooks", () => ({
	useServerUrl: () => "http://192.168.1.10:3030",
}));

await mock.module("@/common/features/session/session-store", () => ({
	useSessionStore: (selector: (state: { activeProfile: { id: string } }) => unknown) => selector({ activeProfile: { id: "profile-1" } }),
}));

// The retry latch itself is covered by query-retry.test.ts; here it is reduced to "a failure shows the retry".
const retryModule = await import("@/common/ui/query-retry");
await mock.module("@/common/ui/query-retry", () => ({
	...retryModule,
	useRetryAfterFailure: (_loading: boolean, failed: boolean) => failed,
}));

const { t } = await import("@/common/i18n/messages");
const { TvButton } = await import("@/platforms/tv/ui/tv-button");
const { TvQueryStatus } = await import("@/platforms/tv/ui/tv-query-status");

type TvQueryStatusProps = Parameters<typeof TvQueryStatus>[0];

const opaque = new Set<unknown>([TvButton]);

function renderQueryStatus(props: Partial<TvQueryStatusProps>): RenderedNode[] {
	return renderTree(createElement(TvQueryStatus, { emptyMessage: "No notifications", failed: false, loading: false, ...props }), {
		opaque,
	});
}

describe("TvQueryStatus", () => {
	test("loading shows the loading message and no actions", () => {
		const tree = renderQueryStatus({ loading: true, onRetry: () => undefined });

		expect(textContent(tree)).toBe(t().loadingGeneric());
		expect(findByType(tree, TvButton)).toBeUndefined();
	});

	test("a failure shows the error message and a primary retry wired to onRetry", () => {
		let retries = 0;
		const tree = renderQueryStatus({
			failed: true,
			onRetry: () => {
				retries += 1;
			},
		});

		expect(textContent(tree)).toBe(t().errorGeneric());
		const retry = findByType(tree, TvButton);
		expect(retry?.props.label).toBe(t().retryButton());
		expect(retry?.props.primary).toBe(true);
		(requireByType(tree, TvButton).props.onPress as () => void)();
		expect(retries).toBe(1);
	});

	test("an empty result shows the empty message with the fallback retry action", () => {
		let retries = 0;
		const tree = renderQueryStatus({
			onRetry: () => {
				retries += 1;
			},
		});

		expect(textContent(tree)).toBe("No notifications");
		const action = findByType(tree, TvButton);
		expect(action?.props.label).toBe(t().retryButton());
		expect(action?.props.primary).toBeUndefined();
		(requireByType(tree, TvButton).props.onPress as () => void)();
		expect(retries).toBe(1);
	});

	test("an empty result without onRetry has no action", () => {
		const tree = renderQueryStatus({});

		expect(textContent(tree)).toBe("No notifications");
		expect(findByType(tree, TvButton)).toBeUndefined();
	});

	test("a failure without onRetry shows no retry button", () => {
		const tree = renderQueryStatus({ failed: true });

		expect(textContent(tree)).toBe(t().errorGeneric());
		expect(findByType(tree, TvButton)).toBeUndefined();
	});
});
