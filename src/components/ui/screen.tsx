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
import { spacing } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";

const styles = StyleSheet.create({
	safe: {
		flex: 1,
	},
	flex: {
		flex: 1,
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
}

export function Screen({ children, scroll = false, style, contentContainerStyle, refreshControl }: ScreenProps) {
	const { colors } = useTheme();
	return (
		<SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
			<KeyboardAvoidingView behavior={Platform.select({ ios: "padding", android: "height" })} style={styles.flex}>
				{scroll ? (
					<ScrollView
						style={styles.flex}
						contentContainerStyle={[styles.scrollContent, contentContainerStyle]}
						keyboardShouldPersistTaps="handled"
						refreshControl={refreshControl}
					>
						{children}
					</ScrollView>
				) : (
					<View style={[styles.flex, style]}>{children}</View>
				)}
			</KeyboardAvoidingView>
		</SafeAreaView>
	);
}
