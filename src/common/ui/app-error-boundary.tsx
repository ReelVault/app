import { Component, type ReactNode } from "react";

import { appErrorCode, recordAppError } from "@/common/lib/global-error-handler";

import { RootErrorFallback } from "./root-error-fallback";

interface AppErrorBoundaryProps {
	children: ReactNode;
}

interface AppErrorBoundaryState {
	error: unknown;
	failed: boolean;
}

/** Root class boundary catching render errors outside the router's own route boundary. */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
	state: AppErrorBoundaryState = { error: undefined, failed: false };

	static getDerivedStateFromError(error: unknown): AppErrorBoundaryState {
		return { error, failed: true };
	}

	componentDidCatch(error: unknown): void {
		recordAppError(error, { source: "boundary" });
	}

	reset = (): void => {
		this.setState({ error: undefined, failed: false });
	};

	render(): ReactNode {
		if (this.state.failed) {
			return <RootErrorFallback code={appErrorCode(this.state.error)} onRetry={this.reset} />;
		}
		return this.props.children;
	}
}
