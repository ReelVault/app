import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { tvColors, tvMetrics } from "./tokens";
import { TvText } from "./tv-text";

const styles = StyleSheet.create({
	screen: {
		flex: 1,
		backgroundColor: tvColors.background,
		paddingLeft: tvMetrics.contentX,
		paddingRight: tvMetrics.safeX,
		paddingTop: tvMetrics.safeTop + 12,
		paddingBottom: tvMetrics.safeBottom,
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
				{title !== undefined ? (
					<TvText variant="title" accessibilityRole="header">
						{title}
					</TvText>
				) : null}
				{children}
			</View>
		</View>
	);
}
