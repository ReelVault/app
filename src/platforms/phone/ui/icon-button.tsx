import ChevronLeft from "lucide-react-native/icons/chevron-left";
import type { ReactNode } from "react";
import { StyleSheet } from "react-native";

import { t } from "@/common/i18n/messages";
import { useTheme } from "@/common/lib/theme-context";
import { iconSize, layout, radius } from "@/platforms/phone/ui/tokens";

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
	disabled: {
		opacity: 0.4,
	},
});

interface IconButtonProps {
	label: string;
	onPress: () => void;
	disabled?: boolean;
	children: ReactNode;
}

export function IconButton({ label, onPress, disabled = false, children }: IconButtonProps) {
	const { colors } = useTheme();
	return (
		<AppPressable
			style={[styles.base, { borderColor: colors.border }, disabled && styles.disabled]}
			onPress={onPress}
			disabled={disabled}
			hitSlop={8}
			accessibilityLabel={label}
			accessibilityState={{ disabled }}
		>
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
