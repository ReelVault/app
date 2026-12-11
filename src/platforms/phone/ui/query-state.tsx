import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { t } from "@/common/i18n/messages";
import { SkeletonGrid } from "./skeleton";
import { StateView } from "./state-view";

interface QueryStateProps {
	loading: boolean;
	failed: boolean;
	onRetry: () => void;
	retryLabel?: string;
	errorTitle?: string;
	errorMessage?: string;
	empty?: boolean;
	icon: LucideIcon;
	errorIcon?: LucideIcon;
	emptyTitle?: string;
	emptyMessage?: string;
	emptyActionLabel?: string;
	onEmptyAction?: () => void;
	skeleton?: ReactNode;
	children: ReactNode;
}

export function QueryState({
	loading,
	failed,
	onRetry,
	retryLabel,
	errorTitle,
	errorMessage,
	empty,
	icon,
	errorIcon,
	emptyTitle,
	emptyMessage,
	emptyActionLabel,
	onEmptyAction,
	skeleton,
	children,
}: QueryStateProps) {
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
	if (empty && emptyTitle !== undefined) {
		return <StateView icon={icon} title={emptyTitle} message={emptyMessage} actionLabel={emptyActionLabel} onAction={onEmptyAction} />;
	}
	return children;
}
