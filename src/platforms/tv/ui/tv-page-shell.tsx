import ArrowLeft from "lucide-react-native/icons/arrow-left";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { t } from "@/common/i18n/messages";
import { TvButton } from "./tv-button";
import { TvText } from "./tv-text";
import { tvColors, tvMetrics } from "./tv-theme";

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: tvColors.background,
		paddingLeft: tvMetrics.contentX,
		paddingRight: tvMetrics.safeX,
		paddingTop: tvMetrics.safeTop + 12,
	},
	backRow: {
		flexDirection: "row",
		marginBottom: 12,
	},
	content: {
		flex: 1,
		gap: 16,
	},
});

export interface TvPageShellProps {
	title?: string;
	onBack: () => void;
	children: ReactNode;
}

export function TvPageShell({ title, onBack, children }: TvPageShellProps) {
	return (
		<View style={styles.screen}>
			<View style={styles.backRow}>
				<TvButton label={t().goBack()} icon={ArrowLeft} onPress={onBack} />
			</View>
			<View style={styles.content}>
				{title !== undefined ? <TvText variant="title">{title}</TvText> : null}
				{children}
			</View>
		</View>
	);
}
