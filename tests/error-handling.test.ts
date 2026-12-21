import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createElement } from "react";

import { findByType, renderTree, requireByType, textContent } from "./helpers/react-tree.helper";

const ERROR_CODE_PATTERN = /^RV-[0-9A-F]{8}$/;

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
}));

await mock.module("react-native", () => ({
	Platform: { OS: "android" },
	Pressable: "Pressable",
	StyleSheet: { create: (styles: Record<string, unknown>) => styles },
	Text: "Text",
	View: "View",
}));

const { t } = await import("@/common/i18n/messages");
const { appErrorCode, installGlobalErrorHandler, recentAppErrors, recordAppError } = await import("@/common/lib/global-error-handler");
const { AppErrorBoundary } = await import("@/common/ui/app-error-boundary");
const { RootErrorFallback } = await import("@/common/ui/root-error-fallback");

function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("app error diagnostics", () => {
	test("derives a stable, error-specific reference code", () => {
		const first = new Error("boom");
		expect(appErrorCode(first)).toMatch(ERROR_CODE_PATTERN);
		expect(appErrorCode(first)).toBe(appErrorCode(new Error("boom")));
		expect(appErrorCode(first)).not.toBe(appErrorCode(new Error("different")));
	});

	test("records source, fatal flag and message while keeping a bounded ring", () => {
		const diagnostic = recordAppError(new Error("recorded"), {
			source: "boundary",
			fatal: true,
			now: () => 1234,
			logger: () => undefined,
		});
		expect(diagnostic).toMatchObject({
			source: "boundary",
			fatal: true,
			at: 1234,
			name: "Error",
			message: "recorded",
		});

		for (let index = 0; index < 25; index += 1) {
			recordAppError(new Error(`burst-${index}`), { logger: () => undefined });
		}
		const recent = recentAppErrors();
		expect(recent).toHaveLength(20);
		expect(recent.at(-1)?.message).toBe("burst-24");
		expect(recent.some((entry) => entry.message === "recorded")).toBe(false);
	});
});

describe("installGlobalErrorHandler", () => {
	test("records global errors and rejections, forwards to the previous handler, and restores on cleanup", () => {
		const handled: Array<[unknown, boolean]> = [];
		const rejectionListeners = new Set<(event: { reason?: unknown }) => void>();
		let currentHandler: (error: unknown, isFatal: boolean) => void = (error, isFatal) => {
			handled.push([error, isFatal]);
		};
		const previous = currentHandler;
		const target = {
			ErrorUtils: {
				getGlobalHandler: () => currentHandler,
				setGlobalHandler: (handler: (error: unknown, isFatal: boolean) => void) => {
					currentHandler = handler;
				},
			},
			addEventListener: (_type: "unhandledrejection", listener: (event: { reason?: unknown }) => void) => {
				rejectionListeners.add(listener);
			},
			removeEventListener: (_type: "unhandledrejection", listener: (event: { reason?: unknown }) => void) => {
				rejectionListeners.delete(listener);
			},
		};
		const reports: Array<{ error: unknown; context: { source: string; fatal: boolean } }> = [];

		const cleanup = installGlobalErrorHandler({
			target,
			report: (error, context) => {
				reports.push({ error, context });
			},
		});

		const fatal = new Error("fatal");
		currentHandler(fatal, true);
		expect(reports).toEqual([{ error: fatal, context: { source: "global", fatal: true } }]);
		expect(handled).toEqual([[fatal, true]]);
		expect(rejectionListeners.size).toBe(1);

		const reason = new Error("rejected");
		for (const listener of rejectionListeners) listener({ reason });
		expect(reports[1]).toEqual({ error: reason, context: { source: "rejection", fatal: false } });

		cleanup();
		expect(currentHandler).toBe(previous);
		expect(rejectionListeners.size).toBe(0);
	});

	test("is a no-op when the runtime exposes neither hook", () => {
		const cleanup = installGlobalErrorHandler({ target: {}, report: () => undefined });
		expect(() => cleanup()).not.toThrow();
	});
});

describe("AppErrorBoundary and RootErrorFallback", () => {
	test("renders children until a render error is caught", () => {
		const boundary = new AppErrorBoundary({ children: createElement("Child") });
		const tree = renderTree(boundary.render());
		expect(findByType(tree, "Child")).toBeDefined();
	});

	test("catches a render error, records it and shows the retryable fallback with the error code", () => {
		const boundary = new AppErrorBoundary({ children: createElement("Child") });
		const error = new Error("render exploded");
		boundary.state = AppErrorBoundary.getDerivedStateFromError(error);
		boundary.componentDidCatch(error);

		const tree = renderTree(boundary.render());
		expect(findByType(tree, "Child")).toBeUndefined();
		const text = textContent(tree);
		expect(text).toContain(t().errorGeneric());
		expect(text).toContain(t().appErrorMessage());
		expect(text).toContain(t().appErrorCode(appErrorCode(error)));
		expect(findByType(tree, "Pressable")?.props.accessibilityLabel).toBe(t().retryButton());
		expect(recentAppErrors().at(-1)?.code).toBe(appErrorCode(error));
	});

	test("root fallback renders the retry action and invokes it", () => {
		let retries = 0;
		const tree = renderTree(
			createElement(RootErrorFallback, {
				code: "RV-12345678",
				onRetry: () => {
					retries += 1;
				},
			}),
		);
		expect(textContent(tree)).toContain(t().appErrorCode("RV-12345678"));
		(requireByType(tree, "Pressable").props.onPress as () => void)();
		expect(retries).toBe(1);
	});
});

describe("root error handling wiring", () => {
	test("both route layouts export Expo Router's ErrorBoundary through the shared fallback", () => {
		for (const surface of ["phone", "tv"] as const) {
			const source = compactSource(`src/platforms/${surface}/app/_layout.tsx`);
			expect(source).toContain("exportfunctionErrorBoundary(");
			expect(source).toContain("<AppRouteErrorBoundaryerror={error}retry={retry}/>");
		}
	});

	test("the app root installs the global handler and wraps the shell in the class boundary", () => {
		const source = compactSource("src/common/ui/app-root.tsx");
		expect(source).toContain("installGlobalErrorHandler();");
		expect(source).toContain("<AppErrorBoundary>{themed}</AppErrorBoundary>");
	});
});
