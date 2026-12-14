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
import { type Edge, SafeAreaView } from "react-native-safe-area-context";
import { useTheme } from "@/common/lib/theme-context";
import { useTabBarVisible } from "@/platforms/phone/ui/main-tab-bar";
import { layout, spacing } from "@/platforms/phone/ui/tokens";

const TAB_BAR_EDGES: readonly Edge[] = ["top", "left", "right"];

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
	const tabBarVisible = useTabBarVisible();
	return (
		<SafeAreaView edges={tabBarVisible ? TAB_BAR_EDGES : undefined} style={[styles.safe, { backgroundColor: colors.background }]}>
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
