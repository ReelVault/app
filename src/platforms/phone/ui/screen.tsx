import type { ReactElement, ReactNode } from "react";
import {
	KeyboardAvoidingView,
	Platform,
	type RefreshControlProps,
	ScrollView,
	type StyleProp,
	StyleSheet,
	View,
	type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { layout, spacing } from "@/common/lib/theme";
import { useTheme } from "@/common/lib/theme-context";

const styles = StyleSheet.create({
	safe: {
		flex: 1,
	},
	flex: {
		flex: 1,
	},
	inset: {
		paddingHorizontal: layout.screenX,
	},
	scrollContent: {
		paddingBottom: spacing.xxl,
	},
});

interface ScreenProps {
	children: ReactNode;
	scroll?: boolean;
	style?: StyleProp<ViewStyle>;
	contentContainerStyle?: StyleProp<ViewStyle>;
	refreshControl?: ReactElement<RefreshControlProps>;
	bleed?: boolean;
}

export function Screen({ children, scroll = false, style, contentContainerStyle, refreshControl, bleed = false }: ScreenProps) {
	const { colors } = useTheme();
	return (
		<SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
			<KeyboardAvoidingView behavior={Platform.select({ ios: "padding", android: "height" })} style={styles.flex}>
				{scroll ? (
					<ScrollView
						style={styles.flex}
						contentContainerStyle={[styles.scrollContent, !bleed && styles.inset, contentContainerStyle]}
						keyboardShouldPersistTaps="handled"
						refreshControl={refreshControl}
					>
						{children}
					</ScrollView>
				) : (
					<View style={[styles.flex, !bleed && styles.inset, style]}>{children}</View>
				)}
			</KeyboardAvoidingView>
		</SafeAreaView>
	);
}
