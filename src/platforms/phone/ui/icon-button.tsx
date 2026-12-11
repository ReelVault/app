import ChevronLeft from "lucide-react-native/icons/chevron-left";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import { t } from "@/common/i18n/messages";
import { iconSize, layout, radius } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppPressable } from "./app-pressable";

const styles = StyleSheet.create({
	base: {
		width: layout.iconButton,
		height: layout.iconButton,
		borderRadius: radius.full,
		borderWidth: layout.hairline,
		alignItems: "center",
		justifyContent: "center",
	},
});

interface IconButtonProps {
	label: string;
	onPress: () => void;
	children: ReactNode;
}

export function IconButton({ label, onPress, children }: IconButtonProps) {
	const { colors } = useTheme();
	return (
		<AppPressable style={[styles.base, { borderColor: colors.border }]} onPress={onPress} hitSlop={8} accessibilityLabel={label}>
			{children}
		</AppPressable>
	);
}

export function BackButton({ onPress }: { onPress: () => void }) {
	const { colors } = useTheme();
	return (
		<IconButton label={t().goBack()} onPress={onPress}>
			<ChevronLeft size={iconSize.lg} color={colors.textPrimary} />
		</IconButton>
	);
}
