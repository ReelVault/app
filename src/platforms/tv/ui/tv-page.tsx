import type { ReactNode } from "react";
import { View } from "react-native";
import { TvText } from "./tv-text";
import { tvColors, tvMetrics } from "./tv-theme";

export interface TvPageProps {
	title: string;
	children: ReactNode;
}

export function TvPage({ title, children }: TvPageProps) {
	return (
		<View
			style={{
				flex: 1,
				gap: 20,
				paddingTop: tvMetrics.safeTop,
				paddingBottom: tvMetrics.safeBottom,
				paddingLeft: tvMetrics.contentX,
				paddingRight: tvMetrics.safeX,
				backgroundColor: tvColors.background,
			}}
		>
			<TvText variant="title">{title}</TvText>
			<View style={{ flex: 1 }}>{children}</View>
		</View>
	);
}
