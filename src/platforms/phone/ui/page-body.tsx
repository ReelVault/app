import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { layout, spacing } from "@/platforms/phone/ui/tokens";

const styles = StyleSheet.create({
	body: {
		gap: layout.sectionGap,
		paddingTop: spacing.lg,
		paddingBottom: spacing.xxl,
	},
});

export function PageBody({ children }: { children: ReactNode }) {
	return <View style={styles.body}>{children}</View>;
}
