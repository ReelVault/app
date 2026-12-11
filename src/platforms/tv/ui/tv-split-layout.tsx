import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { ThemeProvider } from "@/common/lib/theme-context";
import { tvColors, tvMetrics } from "./tv-theme";

const FORM_WIDTH = 380;
const CARD_PADDING = 32;
const BRAND_WIDTH = "40%";

export interface TvSplitLayoutProps {
	brand: ReactNode;
	children: ReactNode;
}

export function TvSplitLayout({ brand, children }: TvSplitLayoutProps) {
	return (
		<ThemeProvider forceScheme="dark">
			<View style={{ flex: 1, flexDirection: "row", backgroundColor: tvColors.background }}>
				<View
					style={{
						width: BRAND_WIDTH,
						justifyContent: "center",
						gap: 20,
						paddingHorizontal: tvMetrics.safeX,
						paddingVertical: tvMetrics.safeTop,
						overflow: "hidden",
					}}
				>
					<View pointerEvents="none" style={StyleSheet.absoluteFill}>
						<LinearGradient
							colors={["rgba(80,244,131,0.22)", "rgba(6,6,6,0)"]}
							start={{ x: 0, y: 0 }}
							end={{ x: 1, y: 1 }}
							style={StyleSheet.absoluteFill}
						/>
					</View>
					{brand}
				</View>
				<View
					style={{
						flex: 1,
						alignItems: "center",
						justifyContent: "center",
						paddingHorizontal: tvMetrics.safeX,
						paddingVertical: tvMetrics.safeTop,
					}}
				>
					<View
						style={{
							width: FORM_WIDTH + CARD_PADDING * 2,
							padding: CARD_PADDING,
							gap: 16,
							borderRadius: tvMetrics.radiusLg,
							backgroundColor: tvColors.surface,
						}}
					>
						{children}
					</View>
				</View>
			</View>
		</ThemeProvider>
	);
}
