import type { ReactNode } from "react";
import { type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { ClapperIcon } from "@/components/ui/brand-logo";
import { Row, rowStyle } from "@/components/ui/row";
import { Stack } from "@/components/ui/stack";
import { fontFamily } from "@/lib/fonts";
import { layout, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppText } from "./app-text";
import { BackButton } from "./icon-button";

const styles = StyleSheet.create({
	container: {
		paddingHorizontal: layout.screenX,
		paddingTop: layout.headerTop,
		paddingBottom: layout.headerBottom,
	},
	row: {
		...rowStyle({ gap: "sm", align: "center" }),
	},
	titleGroup: {
		flex: 1,
		gap: spacing.xs,
	},
	title: {
		fontSize: typography.title,
		fontFamily: fontFamily.title,
	},
});

export interface ScreenHeaderProps {
	title: string;
	subtitle?: string;
	logo?: boolean;
	logoSize?: number;
	onBack?: () => void;
	actions?: ReactNode;
	children?: ReactNode;
	style?: StyleProp<ViewStyle>;
}

export function ScreenHeader({ title, subtitle, logo = false, logoSize = 28, onBack, actions, children, style }: ScreenHeaderProps) {
	const { colors } = useTheme();
	return (
		<Stack gap="sm" style={[styles.container, style]}>
			<View style={styles.row}>
				{onBack ? <BackButton onPress={onBack} /> : null}
				{logo && !onBack ? <ClapperIcon size={logoSize} /> : null}
				<Stack gap="xs" style={styles.titleGroup}>
					<AppText variant="title" color={colors.accent} style={styles.title} numberOfLines={1}>
						{title}
					</AppText>
					{subtitle ? (
						<AppText variant="label" color={colors.textMuted} numberOfLines={1}>
							{subtitle}
						</AppText>
					) : null}
				</Stack>
				{actions ? (
					<Row gap="sm" align="center">
						{actions}
					</Row>
				) : null}
			</View>
			{children !== undefined ? (
				<Row gap="md" align="center">
					{children}
				</Row>
			) : null}
		</Stack>
	);
}
