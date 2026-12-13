import { Platform } from "react-native";

/**
 * Android resolves an embedded font by its asset file name, iOS by the font's PostScript name
 * (the expo-font plugin only adds the files to UIAppFonts on iOS).
 */
const postScriptNames = Platform.OS === "ios";

export const fontFamily = {
	body: postScriptNames ? "Figtree-Regular" : "Figtree_400Regular",
	label: postScriptNames ? "Figtree-Medium" : "Figtree_500Medium",
	button: postScriptNames ? "Figtree-SemiBold" : "Figtree_600SemiBold",
	strong: postScriptNames ? "Figtree-Bold" : "Figtree_700Bold",
	heading: postScriptNames ? "BricolageGrotesque-SemiBold" : "BricolageGrotesque_600SemiBold",
	title: postScriptNames ? "BricolageGrotesque-Bold" : "BricolageGrotesque_700Bold",
	display: postScriptNames ? "BricolageGrotesque-ExtraBold" : "BricolageGrotesque_800ExtraBold",
} as const;
