import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

import { AppText } from "@/platforms/phone/ui/app-text";
import { Row } from "@/platforms/phone/ui/row";
import { layout } from "@/platforms/phone/ui/tokens";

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
