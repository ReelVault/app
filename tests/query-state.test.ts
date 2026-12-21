import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { LucideIcon } from "lucide-react-native";
import { createElement, type ReactNode } from "react";

import { findByType, type RenderedNode, renderTree, requireByType, textContent } from "./helpers/react-tree.helper";

const reactExports = await import("react");

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
}));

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

let mockServerUrl: string | undefined = "http://a:1";
let mockProfileId: string | undefined = "profile-1";

await mock.module("@/common/features/browse/hooks", () => ({
	useServerUrl: () => mockServerUrl,
}));

await mock.module("@/common/features/session/session-store", () => ({
	useSessionStore: (selector: (state: { activeProfile: { id: string } | undefined }) => unknown) =>
		selector({ activeProfile: mockProfileId === undefined ? undefined : { id: mockProfileId } }),
}));

const { AppButton } = await import("@/platforms/phone/ui/app-button");
const { QueryState } = await import("@/platforms/phone/ui/query-state");
const { SkeletonGrid } = await import("@/platforms/phone/ui/skeleton");

const opaque = new Set<unknown>([AppButton, SkeletonGrid]);
const noop = () => undefined;
const content = createElement("Content", null, "Loaded content");

interface HookRuntime {
	states: unknown[];
}

interface ReactInternals {
	H: { useState: (initial: unknown) => [unknown, (next: unknown) => void] } | null;
}

const INTERNALS_KEY = "__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE";

function isReactInternals(value: unknown): value is ReactInternals {
	return typeof value === "object" && value !== null && "H" in value;
}

function reactInternals(): ReactInternals {
	const value: unknown = Reflect.get(reactExports, INTERNALS_KEY);
	if (!isReactInternals(value)) throw new Error("React internals dispatcher is unavailable");
	return value;
}

/** Runs the component against React's own useState dispatcher so the real retry hook keeps state across renders. */
function renderWithHooks(runtime: HookRuntime, render: () => RenderedNode[]): RenderedNode[] {
	const internals = reactInternals();
	const previous = internals.H;
	let cursor = 0;
	const dispatcher: ReactInternals["H"] = {
		useState: (initial) => {
			const index = cursor;
			cursor += 1;
			if (index >= runtime.states.length) {
				runtime.states[index] = typeof initial === "function" ? (initial as () => unknown)() : initial;
			}
			const setState = (next: unknown): void => {
				runtime.states[index] = typeof next === "function" ? (next as (previousValue: unknown) => unknown)(runtime.states[index]) : next;
			};
			return [runtime.states[index], setState];
		},
	};
	internals.H = dispatcher;
	try {
		return render();
	} finally {
		internals.H = previous;
	}
}

function createHookRuntime(): HookRuntime {
	return { states: [] };
}

function TestIcon({ size, color }: { size?: number; color?: string }): ReactNode {
	return createElement("Icon", { size, color });
}

function ErrorTestIcon({ size, color }: { size?: number; color?: string }): ReactNode {
	return createElement("ErrorIcon", { size, color });
}

const icon = TestIcon as unknown as LucideIcon;
const errorIcon = ErrorTestIcon as unknown as LucideIcon;

function renderQueryState(props: Parameters<typeof QueryState>[0], runtime = createHookRuntime()): RenderedNode[] {
	return renderWithHooks(runtime, () => renderTree(createElement(QueryState, props), { opaque }));
}

describe("QueryState", () => {
	describe("loading", () => {
		test("renders the default two-row skeleton and hides the content", () => {
			const tree = renderQueryState({ children: content, failed: false, icon, loading: true, onRetry: noop });

			expect(findByType(tree, SkeletonGrid)?.props.rows).toBe(2);
			expect(findByType(tree, "Content")).toBeUndefined();
			expect(textContent(tree)).toBe("");
		});

		test("renders a caller-provided skeleton instead of the default grid", () => {
			const tree = renderQueryState({
				children: content,
				failed: false,
				icon,
				loading: true,
				onRetry: noop,
				skeleton: createElement("CustomSkeleton"),
			});

			expect(findByType(tree, "CustomSkeleton")).toBeDefined();
			expect(findByType(tree, SkeletonGrid)).toBeUndefined();
		});

		test("keeps the error and retry visible when a failed query is loading again", () => {
			const tree = renderQueryState({
				children: content,
				empty: true,
				emptyTitle: "Nothing here",
				failed: true,
				icon,
				loading: true,
				onRetry: noop,
			});

			expect(findByType(tree, SkeletonGrid)).toBeUndefined();
			expect(textContent(tree)).toContain("Something went wrong");
			expect(findByType(tree, AppButton)?.props.label).toBe("Retry");
		});

		test("keeps a latched retry visible while a retry of the same query is loading again", () => {
			const runtime = createHookRuntime();
			renderQueryState({ children: content, failed: true, icon, loading: false, onRetry: noop, retryResetKey: "filter=a" }, runtime);
			const tree = renderQueryState(
				{ children: content, failed: false, icon, loading: true, onRetry: noop, retryResetKey: "filter=a" },
				runtime,
			);

			expect(findByType(tree, SkeletonGrid)).toBeUndefined();
			expect(textContent(tree)).toContain("Something went wrong");
			expect(findByType(tree, AppButton)?.props.label).toBe("Retry");
		});

		test("changing the query reset key drops the latched failure while the new query loads", () => {
			const runtime = createHookRuntime();
			renderQueryState({ children: content, failed: true, icon, loading: false, onRetry: noop, retryResetKey: "filter=a" }, runtime);
			const tree = renderQueryState(
				{ children: content, failed: false, icon, loading: true, onRetry: noop, retryResetKey: "filter=ab" },
				runtime,
			);

			expect(findByType(tree, SkeletonGrid)).toBeDefined();
			expect(findByType(tree, AppButton)).toBeUndefined();
			expect(textContent(tree)).toBe("");
		});

		test("changing the active server or profile drops the latched failure for the same query key", () => {
			mockServerUrl = "http://a:1";
			mockProfileId = "profile-1";
			try {
				const byServer = createHookRuntime();
				renderQueryState({ children: content, failed: true, icon, loading: false, onRetry: noop, retryResetKey: "same" }, byServer);
				mockServerUrl = "http://b:2";
				const afterServer = renderQueryState(
					{ children: content, failed: false, icon, loading: true, onRetry: noop, retryResetKey: "same" },
					byServer,
				);
				expect(findByType(afterServer, SkeletonGrid)).toBeDefined();
				expect(findByType(afterServer, AppButton)).toBeUndefined();

				mockServerUrl = "http://a:1";
				const byProfile = createHookRuntime();
				renderQueryState({ children: content, failed: true, icon, loading: false, onRetry: noop, retryResetKey: "same" }, byProfile);
				mockProfileId = "profile-2";
				const afterProfile = renderQueryState(
					{ children: content, failed: false, icon, loading: true, onRetry: noop, retryResetKey: "same" },
					byProfile,
				);
				expect(findByType(afterProfile, SkeletonGrid)).toBeDefined();
				expect(findByType(afterProfile, AppButton)).toBeUndefined();
			} finally {
				mockServerUrl = "http://a:1";
				mockProfileId = "profile-1";
			}
		});
	});

	describe("error", () => {
		test("renders the default error copy with a retry action wired to onRetry", () => {
			let retries = 0;
			const tree = renderQueryState({
				children: content,
				failed: true,
				icon,
				loading: false,
				onRetry: () => {
					retries += 1;
				},
			});

			expect(textContent(tree)).toContain("Something went wrong");
			expect(textContent(tree)).toContain("Can't reach the server. Check your connection and try again.");
			const retry = findByType(tree, AppButton);
			expect(retry?.props.label).toBe("Retry");
			(requireByType(tree, AppButton).props.onPress as () => void)();
			expect(retries).toBe(1);
		});

		test("custom copy, retry label and error icon override the defaults", () => {
			const tree = renderQueryState({
				children: content,
				errorIcon,
				errorMessage: "No network",
				errorTitle: "Offline",
				failed: true,
				icon,
				loading: false,
				onRetry: noop,
				retryLabel: "Try again",
			});

			expect(textContent(tree)).toContain("Offline");
			expect(textContent(tree)).toContain("No network");
			expect(findByType(tree, AppButton)?.props.label).toBe("Try again");
			expect(findByType(tree, "ErrorIcon")).toBeDefined();
			expect(findByType(tree, "Icon")).toBeUndefined();
		});

		test("wins over the empty state", () => {
			const tree = renderQueryState({
				children: content,
				empty: true,
				emptyTitle: "Nothing here",
				failed: true,
				icon,
				loading: false,
				onRetry: noop,
			});

			expect(textContent(tree)).toContain("Something went wrong");
			expect(textContent(tree)).not.toContain("Nothing here");
		});
	});

	describe("empty", () => {
		test("renders the empty title, message and an action that calls onEmptyAction", () => {
			let actions = 0;
			const tree = renderQueryState({
				children: content,
				empty: true,
				emptyActionLabel: "Browse",
				emptyMessage: "Add something to your library",
				emptyTitle: "Nothing here",
				failed: false,
				icon,
				loading: false,
				onEmptyAction: () => {
					actions += 1;
				},
				onRetry: noop,
			});

			expect(textContent(tree)).toContain("Nothing here");
			expect(textContent(tree)).toContain("Add something to your library");
			const action = findByType(tree, AppButton);
			expect(action?.props.label).toBe("Browse");
			(requireByType(tree, AppButton).props.onPress as () => void)();
			expect(actions).toBe(1);
		});

		test("renders no action when the empty state has none", () => {
			const tree = renderQueryState({
				children: content,
				empty: true,
				emptyTitle: "Nothing here",
				failed: false,
				icon,
				loading: false,
				onRetry: noop,
			});

			expect(textContent(tree)).toContain("Nothing here");
			expect(findByType(tree, AppButton)).toBeUndefined();
		});
	});

	describe("data", () => {
		test("renders the children when the query has data", () => {
			const tree = renderQueryState({ children: content, failed: false, icon, loading: false, onRetry: noop });

			expect(findByType(tree, "Content")).toBeDefined();
			expect(textContent(tree)).toBe("Loaded content");
		});
	});
});

// The rendered tests above mock React Native; the contract is also pinned at the source
// alongside the typecheck that rejects an empty state without its title.
function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("QueryState retry latch", () => {
	test("scopes the query identity with the active server and profile", () => {
		const source = compactSource("src/platforms/phone/ui/query-state.tsx");

		expect(source).toContain("constserverUrl=useServerUrl();");
		expect(source).toContain("constactiveProfileId=useSessionStore((state)=>state.activeProfile?.id);");
		expect(source).toContain("retryResetKeyWithIdentity(serverUrl,activeProfileId,retryResetKey)");
		expect(source).toContain("useRetryAfterFailure(loading,failed,resetKey)");
		expect(source).toContain("if(loading&&!showRetry)return");
		expect(source).toContain("if(showRetry)");
	});
});

describe("QueryState empty contract", () => {
	test("an empty state is typed as a pair with its title and renders whenever empty is set", () => {
		const source = compactSource("src/platforms/phone/ui/query-state.tsx");

		expect(source).toContain("empty:boolean;emptyTitle:string;");
		expect(source).toContain("empty?:undefined;emptyTitle?:undefined;");
		expect(source).toContain("if(props.empty)");
		expect(source).not.toContain("empty&&emptyTitle!==undefined");
	});

	test("consumers omit the empty state instead of passing disabled placeholders", () => {
		for (const path of ["src/platforms/phone/screens/person/[id].tsx", "src/platforms/phone/screens/updates.tsx"]) {
			const source = compactSource(path);
			expect(source).not.toContain("empty={false}");
			expect(source).not.toContain('emptyTitle=""');
		}
	});
});
