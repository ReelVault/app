import {
	BricolageGrotesque_600SemiBold,
	BricolageGrotesque_700Bold,
	BricolageGrotesque_800ExtraBold,
} from "@expo-google-fonts/bricolage-grotesque";
import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold } from "@expo-google-fonts/figtree";

export const fontAssets = {
	Figtree_400Regular,
	Figtree_500Medium,
	Figtree_600SemiBold,
	BricolageGrotesque_600SemiBold,
	BricolageGrotesque_700Bold,
	BricolageGrotesque_800ExtraBold,
};

export const fontFamily = {
	body: "Figtree_400Regular",
	label: "Figtree_500Medium",
	button: "Figtree_600SemiBold",
	heading: "BricolageGrotesque_600SemiBold",
	title: "BricolageGrotesque_700Bold",
	display: "BricolageGrotesque_800ExtraBold",
} as const;
