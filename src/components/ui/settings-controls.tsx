import { type ReactNode, useMemo } from "react";
import { type StyleProp, StyleSheet, Switch, View, type ViewStyle } from "react-native";
import { AppPressable } from "@/components/ui/app-pressable";
import type { ThemeColors } from "@/lib/theme";
import { layout, radius, spacing, typography } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppText } from "./app-text";

const createStyles = (colors: ThemeColors) =>
	StyleSheet.create({
		section: {
			gap: spacing.sm,
		},
		card: {
			borderRadius: radius.lg,
			backgroundColor: colors.surface,
			overflow: "hidden",
		},
		block: {
			gap: spacing.md,
			padding: spacing.lg,
		},
		row: {
			flexDirection: "row",
			alignItems: "center",
			justifyContent: "space-between",
			gap: spacing.md,
			paddingHorizontal: spacing.lg,
			paddingVertical: spacing.md,
			minHeight: layout.rowMinHeight,
		},
		rowPressed: {
			backgroundColor: colors.surfaceElevated,
		},
		rowLabel: {
			flex: 1,
		},
		stepper: {
			flexDirection: "row",
			alignItems: "center",
			gap: spacing.md,
		},
		stepperButton: {
			width: 36,
			height: 36,
			borderRadius: radius.sm,
			backgroundColor: colors.surfaceElevated,
			alignItems: "center",
			justifyContent: "center",
		},
		stepperLabel: {
			fontSize: typography.heading,
			color: colors.textPrimary,
		},
	});

function useMemoStyles(colors: ThemeColors) {
	return useMemo(() => createStyles(colors), [colors]);
}

const MINUS_GLYPH = "\u2212";
const PLUS_GLYPH = "+";

interface SectionProps {
	title: string;
	children: ReactNode;
	style?: StyleProp<ViewStyle>;
}

export function SettingsSection({ title, children, style }: SectionProps) {
	const { colors } = useTheme();
	const styles = useMemoStyles(colors);
	return (
		<View style={[styles.section, style]}>
			<AppText variant="label" color={colors.textMuted}>
				{title}
			</AppText>
			<View style={styles.card}>{children}</View>
		</View>
	);
}

export function SettingsBlock({ children }: { children: ReactNode }) {
	const { colors } = useTheme();
	const styles = useMemoStyles(colors);
	return <View style={styles.block}>{children}</View>;
}

interface SwitchRowProps {
	label: string;
	value: boolean;
	onChange: (next: boolean) => void;
}

export function SwitchRow({ label, value, onChange }: SwitchRowProps) {
	const { colors } = useTheme();
	const styles = useMemoStyles(colors);
	return (
		<View style={styles.row}>
			<AppText style={styles.rowLabel}>{label}</AppText>
			<Switch
				value={value}
				onValueChange={onChange}
				trackColor={{ false: colors.border, true: colors.accent }}
				thumbColor={colors.onAccent}
				accessibilityLabel={label}
				accessibilityState={{ checked: value }}
			/>
		</View>
	);
}

interface OptionsRowProps<T extends string> {
	label: string;
	value: T;
	options: ReadonlyArray<{ value: T; label: string }>;
	onChange: (next: T) => void;
}

export function OptionsRow<T extends string>({ label, value, options, onChange }: OptionsRowProps<T>) {
	const { colors } = useTheme();
	const styles = useMemoStyles(colors);
	const current = options.find((option) => option.value === value);
	const advance = (): void => {
		const index = options.findIndex((option) => option.value === value);
		const next = options[(index + 1) % options.length];
		onChange(next.value);
	};
	return (
		<AppPressable
			style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
			onPress={advance}
			accessibilityRole="button"
			accessibilityLabel={`${label}, ${current?.label ?? value}`}
		>
			<AppText style={styles.rowLabel}>{label}</AppText>
			<AppText variant="label" color={colors.textMuted}>
				{current?.label ?? value}
			</AppText>
		</AppPressable>
	);
}

interface StepperRowProps {
	label: string;
	value: number;
	min: number;
	max: number;
	step: number;
	format?: (value: number) => string;
	onChange: (next: number) => void;
}

export function StepperRow({ label, value, min, max, step, format, onChange }: StepperRowProps) {
	const { colors } = useTheme();
	const styles = useMemoStyles(colors);
	return (
		<View style={styles.row}>
			<AppText style={styles.rowLabel}>{label}</AppText>
			<View style={styles.stepper}>
				<AppPressable
					style={styles.stepperButton}
					hitSlop={8}
					disabled={value <= min}
					onPress={() => onChange(Math.max(min, value - step))}
					accessibilityRole="button"
					accessibilityLabel={`${MINUS_GLYPH} ${label}`}
					accessibilityState={{ disabled: value <= min }}
				>
					<AppText style={styles.stepperLabel}>{MINUS_GLYPH}</AppText>
				</AppPressable>
				<AppText variant="label" color={colors.textMuted} accessibilityLabel={`${label}: ${format ? format(value) : value}`}>
					{format !== undefined ? format(value) : String(value)}
				</AppText>
				<AppPressable
					style={styles.stepperButton}
					hitSlop={8}
					disabled={value >= max}
					onPress={() => onChange(Math.min(max, value + step))}
					accessibilityRole="button"
					accessibilityLabel={`${PLUS_GLYPH} ${label}`}
					accessibilityState={{ disabled: value >= max }}
				>
					<AppText style={styles.stepperLabel}>{PLUS_GLYPH}</AppText>
				</AppPressable>
			</View>
		</View>
	);
}
