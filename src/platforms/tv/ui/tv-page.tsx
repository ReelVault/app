import ArrowLeft from "lucide-react-native/icons/arrow-left";
import type { ReactNode } from "react";
import { View } from "react-native";
import { t } from "@/common/i18n/messages";
import { TvButton } from "./tv-button";
import { TvText } from "./tv-text";
import { tvColors, tvMetrics } from "./tv-theme";

export interface TvPageProps {
	title: string;
	onBack: () => void;
	children: ReactNode;
}

export function TvPage({ title, onBack, children }: TvPageProps) {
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
			<View style={{ flexDirection: "row", alignItems: "center", gap: 20 }}>
				<TvButton label={t().goBack()} icon={ArrowLeft} onPress={onBack} />
				<TvText variant="title">{title}</TvText>
			</View>
			<View style={{ flex: 1 }}>{children}</View>
		</View>
	);
}
