import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { layout } from "@/common/lib/theme";
import { AppText } from "@/common/ui/app-text";
import { Row } from "@/common/ui/row";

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
