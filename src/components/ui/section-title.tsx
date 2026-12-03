import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { layout } from "@/lib/theme";
import { AppText } from "./app-text";

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: layout.screenX,
	},
});

interface SectionTitleProps {
	children: string;
	trailing?: ReactNode;
}

export function SectionTitle({ children, trailing }: SectionTitleProps) {
	return (
		<View style={styles.row}>
			<AppText variant="heading">{children}</AppText>
			{trailing}
		</View>
	);
}
