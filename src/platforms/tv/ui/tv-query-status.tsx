import { StyleSheet, View } from "react-native";
import { useServerUrl } from "@/common/features/browse/hooks";
import { t } from "@/common/i18n/messages";
import { TvButton } from "./tv-button";
import { retryResetKeyWithServer, useRetryAfterFailure } from "./tv-query-retry";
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
	const showRetry = useRetryAfterFailure(loading, failed, retryResetKeyWithServer(serverUrl, retryResetKey));
	return (
		<View style={styles.state}>
			<TvText variant="body">{statusMessage(loading, failed, emptyMessage)}</TvText>
			{showRetry && onRetry !== undefined ? <TvButton label={t().retryButton()} primary onPress={onRetry} /> : null}
		</View>
	);
}
