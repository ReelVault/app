import type { LucideIcon } from "lucide-react-native";
import { StyleSheet } from "react-native";
import { spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/common/ui/app-text";
import { Stack } from "@/common/ui/stack";
import { AppButton } from "./app-button";

const styles = StyleSheet.create({
	container: {
		paddingVertical: spacing.xxl,
		paddingHorizontal: spacing.xl,
	},
	message: {
		textAlign: "center",
	},
});

const ICON_SIZE = 44;

interface StateViewProps {
	icon: LucideIcon;
	title: string;
	message?: string;
	actionLabel?: string;
	onAction?: () => void;
}

export function StateView({ icon: Icon, title, message, actionLabel, onAction }: StateViewProps) {
	const { colors } = useTheme();
	return (
		<Stack gap="md" align="center" style={styles.container}>
			<Icon size={ICON_SIZE} color={colors.textMuted} strokeWidth={1.5} />
			<AppText variant="heading">{title}</AppText>
			{message ? (
				<AppText variant="body" style={styles.message}>
					{message}
				</AppText>
			) : null}
			{actionLabel && onAction ? <AppButton label={actionLabel} variant="tonal" onPress={onAction} /> : null}
		</Stack>
	);
}
