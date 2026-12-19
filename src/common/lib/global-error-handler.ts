import { noop } from "./noop";

type AppErrorSource = "global" | "boundary" | "rejection";

export interface AppErrorDiagnostic {
	code: string;
	name: string;
	message: string;
	stack: string | undefined;
	source: AppErrorSource;
	fatal: boolean;
	at: number;
}

export interface AppErrorRecordOptions {
	source?: AppErrorSource;
	fatal?: boolean;
	now?: () => number;
	logger?: (message: string, diagnostic: AppErrorDiagnostic) => void;
}

const MAX_DIAGNOSTICS = 20;
const diagnostics: AppErrorDiagnostic[] = [];

function errorName(error: unknown): string {
	if (error instanceof Error && error.name.length > 0) return error.name;
	return typeof error;
}

function errorMessage(error: unknown): string {
	if (error instanceof Error) return error.message;
	if (typeof error === "string") return error;
	return "Unknown error";
}

/** A short, deterministic reference shown to the user so a report can be matched to the diagnostic buffer. */
export function appErrorCode(error: unknown): string {
	const text = `${errorName(error)}:${errorMessage(error)}`;
	let hash = 0x811c9dc5;
	for (let index = 0; index < text.length; index += 1) {
		hash ^= text.charCodeAt(index);
		hash = Math.imul(hash, 0x01000193) >>> 0;
	}
	return `RV-${hash.toString(16).toUpperCase().padStart(8, "0")}`;
}

/** Records a bounded in-memory diagnostic and logs it without replacing the platform handler. */
export function recordAppError(error: unknown, options: AppErrorRecordOptions = {}): AppErrorDiagnostic {
	const diagnostic: AppErrorDiagnostic = {
		code: appErrorCode(error),
		name: errorName(error),
		message: errorMessage(error),
		stack: error instanceof Error ? error.stack : undefined,
		source: options.source ?? "global",
		fatal: options.fatal ?? false,
		at: (options.now ?? Date.now)(),
	};
	diagnostics.push(diagnostic);
	if (diagnostics.length > MAX_DIAGNOSTICS) diagnostics.splice(0, diagnostics.length - MAX_DIAGNOSTICS);
	(options.logger ?? console.error)("[reelvault] app error", diagnostic);
	return diagnostic;
}

export function recentAppErrors(): readonly AppErrorDiagnostic[] {
	return [...diagnostics];
}

type GlobalErrorHandler = (error: unknown, isFatal: boolean) => void;

interface GlobalErrorUtils {
	getGlobalHandler?: (() => GlobalErrorHandler) | undefined;
	setGlobalHandler?: ((handler: GlobalErrorHandler) => void) | undefined;
}

interface RejectionEvent {
	reason?: unknown;
}

interface GlobalErrorTarget {
	ErrorUtils?: GlobalErrorUtils | undefined;
	addEventListener?: ((type: "unhandledrejection", listener: (event: RejectionEvent) => void) => void) | undefined;
	removeEventListener?: ((type: "unhandledrejection", listener: (event: RejectionEvent) => void) => void) | undefined;
}

export interface GlobalErrorHandlerOptions {
	target?: GlobalErrorTarget | undefined;
	report?: ((error: unknown, context: { source: "global" | "rejection"; fatal: boolean }) => void) | undefined;
}

/**
 * Hooks the React Native global error handler and, where the runtime exposes it, unhandled promise
 * rejections. Every error is recorded locally and then forwarded to the previous handler so the
 * platform redbox/fatal handling keeps working. Returns a cleanup that restores the previous hooks.
 */
export function installGlobalErrorHandler(options: GlobalErrorHandlerOptions = {}): () => void {
	const target: GlobalErrorTarget = options.target ?? globalThis;
	const report = options.report ?? ((error, context) => recordAppError(error, context));
	const utils = target.ErrorUtils;
	const previous = utils?.getGlobalHandler?.();
	const handler: GlobalErrorHandler = (error, isFatal) => {
		report(error, { source: "global", fatal: isFatal });
		previous?.(error, isFatal);
	};
	if (utils?.setGlobalHandler !== undefined) utils.setGlobalHandler(handler);

	const onRejection = (event: RejectionEvent): void => {
		report(event.reason, { source: "rejection", fatal: false });
	};
	target.addEventListener?.("unhandledrejection", onRejection);

	return () => {
		if (utils?.setGlobalHandler !== undefined) {
			if (utils.getGlobalHandler?.() === handler) {
				if (previous !== undefined) utils.setGlobalHandler(previous);
				else utils.setGlobalHandler(noop);
			}
		}
		target.removeEventListener?.("unhandledrejection", onRejection);
	};
}
