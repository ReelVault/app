import { StyleSheet, View } from "react-native";

import { useServerUrl } from "@/common/features/browse/hooks";
import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { retryResetKeyWithIdentity, useRetryAfterFailure } from "@/common/ui/query-retry";

import { TvButton } from "./tv-button";
import { resolveTvEmptyAction } from "./tv-empty-action";
import { TvText } from "./tv-text";

const styles = StyleSheet.create({
	state: {
		alignItems: "flex-start",
		gap: 12,
		paddingTop: 12,
	},
});

export interface TvQueryStatusProps {
	loading: boolean;
	failed: boolean;
	emptyMessage: string;
	onRetry?: () => void;
	/** Identity of the query: when it changes, a latched retry from the previous query drops. */
	retryResetKey?: string;
}

function statusMessage(loading: boolean, failed: boolean, emptyMessage: string): string {
	if (loading) return t().loadingGeneric();
	if (failed) return t().errorGeneric();
	return emptyMessage;
}

export function TvQueryStatus({ loading, failed, emptyMessage, onRetry, retryResetKey }: TvQueryStatusProps) {
	const serverUrl = useServerUrl();
	const activeProfileId = useSessionStore((state) => state.activeProfile?.id);
	const showRetry = useRetryAfterFailure(loading, failed, retryResetKeyWithIdentity(serverUrl, activeProfileId, retryResetKey));
	const emptyAction = resolveTvEmptyAction(undefined, onRetry, t().retryButton());
	return (
		<View style={styles.state}>
			<TvText variant="body">{statusMessage(loading, failed, emptyMessage)}</TvText>
			{showRetry && onRetry !== undefined ? <TvButton label={t().retryButton()} primary onPress={onRetry} /> : null}
			{!(loading || failed) && emptyAction !== undefined ? <TvButton label={emptyAction.label} onPress={emptyAction.onPress} /> : null}
		</View>
	);
}
