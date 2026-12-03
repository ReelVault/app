import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { Row } from "@/components/ui/row";
import { layout } from "@/lib/theme";
import { AppText } from "./app-text";

const styles = StyleSheet.create({
	row: {
		paddingHorizontal: layout.screenX,
	},
});

interface SectionTitleProps {
	children: string;
	trailing?: ReactNode;
}

export function SectionTitle({ children, trailing }: SectionTitleProps) {
	return (
		<Row align="center" justify="space-between" style={styles.row}>
			<AppText variant="heading">{children}</AppText>
			{trailing}
		</Row>
	);
}
