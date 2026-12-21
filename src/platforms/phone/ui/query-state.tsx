import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";

import { useServerUrl } from "@/common/features/browse/hooks";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/common/ui/query-retry";

import { SkeletonGrid } from "./skeleton";
import { StateView } from "./state-view";

interface QueryStateBaseProps {
	loading: boolean;
	failed: boolean;
	onRetry: () => void;
	retryLabel?: string;
	errorTitle?: string;
	errorMessage?: string;
	/** Identity of the query: when it changes, a latched retry from the previous query drops. */
	retryResetKey?: string;
	icon: LucideIcon;
	errorIcon?: LucideIcon;
	skeleton?: ReactNode;
	children: ReactNode;
}

type QueryStateEmptyProps =
	| {
			empty: boolean;
			emptyTitle: string;
			emptyMessage?: string;
			emptyActionLabel?: string;
			onEmptyAction?: () => void;
	  }
	| {
			empty?: undefined;
			emptyTitle?: undefined;
			emptyMessage?: undefined;
			emptyActionLabel?: undefined;
			onEmptyAction?: undefined;
	  };

type QueryStateProps = QueryStateBaseProps & QueryStateEmptyProps;

export function QueryState(props: QueryStateProps) {
	const { loading, failed, onRetry, retryLabel, retryResetKey, errorTitle, errorMessage, icon, errorIcon, skeleton, children } = props;
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const resetKey = retryResetKeyWithIdentity(serverUrl, activeProfileId, retryResetKey);
	const showRetry = useRetryAfterFailure(loading, failed, resetKey);
	if (loading && !showRetry) return skeleton ?? <SkeletonGrid rows={2} />;
	if (showRetry) {
		return (
			<StateView
				icon={errorIcon ?? icon}
				title={errorTitle ?? t().errorGeneric()}
				message={errorMessage ?? t().errorNetwork()}
				actionLabel={retryLabel ?? t().retryButton()}
				onAction={onRetry}
			/>
		);
	}
	if (props.empty) {
		return (
			<StateView
				icon={icon}
				title={props.emptyTitle}
				message={props.emptyMessage}
				actionLabel={props.emptyActionLabel}
				onAction={props.onEmptyAction}
			/>
		);
	}
	return children;
}
