import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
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
	content: {
		flex: 1,
		gap: 16,
	},
});

export interface TvPageShellProps {
	title?: string;
	children: ReactNode;
}

export function TvPageShell({ title, children }: TvPageShellProps) {
	return (
		<View style={styles.screen}>
			<View style={styles.content}>
				{title !== undefined ? <TvText variant="title">{title}</TvText> : null}
				{children}
			</View>
		</View>
	);
}
