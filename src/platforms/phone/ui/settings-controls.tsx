import { type ReactNode, useMemo } from "react";
import { type StyleProp, StyleSheet, Switch, View, type ViewStyle } from "react-native";

import { stepStepperValue } from "@/common/lib/stepper";
import type { ThemeColors } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";
import { AppPressable } from "@/platforms/phone/ui/app-pressable";
import { AppText } from "@/platforms/phone/ui/app-text";
import { Row } from "@/platforms/phone/ui/row";
import { rowStyle } from "@/platforms/phone/ui/row-style";
import { Stack } from "@/platforms/phone/ui/stack";
import { layout, radius, spacing, typography } from "@/platforms/phone/ui/tokens";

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
			padding: spacing.lg,
		},
		row: {
			...rowStyle({ gap: "md", align: "center", justify: "space-between" }),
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
		stepperButton: {
			width: layout.touchTarget,
			height: layout.touchTarget,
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
	return (
		<Stack gap="md" style={styles.block}>
			{children}
		</Stack>
	);
}

interface SwitchRowProps {
	label: string;
	value: boolean;
	onChange: (next: boolean) => void;
	disabled?: boolean;
}

export function SwitchRow({ label, value, onChange, disabled = false }: SwitchRowProps) {
	const { colors } = useTheme();
	const styles = useMemoStyles(colors);
	return (
		<View style={styles.row}>
			<AppText style={styles.rowLabel} color={disabled ? colors.textMuted : undefined}>
				{label}
			</AppText>
			<Switch
				value={value}
				disabled={disabled}
				onValueChange={onChange}
				trackColor={{ false: colors.border, true: colors.accent }}
				thumbColor={value ? colors.onAccent : colors.textMuted}
				accessibilityLabel={label}
				accessibilityState={{ checked: value, disabled }}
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
			<Row gap="md" align="center">
				<AppPressable
					style={styles.stepperButton}
					hitSlop={8}
					disabled={value <= min}
					onPress={() => onChange(stepStepperValue(value, { min, max, step }, -1))}
					accessibilityRole="button"
					accessibilityLabel={`${MINUS_GLYPH} ${label}`}
					accessibilityState={{ disabled: value <= min }}
				>
					<AppText style={styles.stepperLabel} allowFontScaling={false}>
						{MINUS_GLYPH}
					</AppText>
				</AppPressable>
				<AppText variant="label" color={colors.textMuted} accessibilityLabel={`${label}: ${format ? format(value) : value}`}>
					{format !== undefined ? format(value) : String(value)}
				</AppText>
				<AppPressable
					style={styles.stepperButton}
					hitSlop={8}
					disabled={value >= max}
					onPress={() => onChange(stepStepperValue(value, { min, max, step }, 1))}
					accessibilityRole="button"
					accessibilityLabel={`${PLUS_GLYPH} ${label}`}
					accessibilityState={{ disabled: value >= max }}
				>
					<AppText style={styles.stepperLabel} allowFontScaling={false}>
						{PLUS_GLYPH}
					</AppText>
				</AppPressable>
			</Row>
		</View>
	);
}
