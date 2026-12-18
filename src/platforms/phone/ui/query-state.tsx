import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { t } from "@/common/i18n/messages";
import { SkeletonGrid } from "./skeleton";
import { StateView } from "./state-view";

interface QueryStateBaseProps {
	loading: boolean;
	failed: boolean;
	onRetry: () => void;
	retryLabel?: string;
	errorTitle?: string;
	errorMessage?: string;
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
	const { loading, failed, onRetry, retryLabel, errorTitle, errorMessage, icon, errorIcon, skeleton, children } = props;
	if (loading) return skeleton ?? <SkeletonGrid rows={2} />;
	if (failed) {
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
