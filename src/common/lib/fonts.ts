import { BricolageGrotesque_600SemiBold } from "@expo-google-fonts/bricolage-grotesque/600SemiBold";
import { BricolageGrotesque_700Bold } from "@expo-google-fonts/bricolage-grotesque/700Bold";
import { BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque/800ExtraBold";
import { Figtree_400Regular } from "@expo-google-fonts/figtree/400Regular";
import { Figtree_500Medium } from "@expo-google-fonts/figtree/500Medium";
import { Figtree_600SemiBold } from "@expo-google-fonts/figtree/600SemiBold";
import { Figtree_700Bold } from "@expo-google-fonts/figtree/700Bold";
import type { FontMap } from "expo-font";
import { isTvBuild } from "@/common/lib/build-variant";

export const fontAssets: FontMap = isTvBuild
	? {
			Figtree_400Regular,
			Figtree_500Medium,
			BricolageGrotesque_600SemiBold,
			BricolageGrotesque_700Bold,
			BricolageGrotesque_800ExtraBold,
		}
	: {
			Figtree_400Regular,
			Figtree_500Medium,
			Figtree_600SemiBold,
			Figtree_700Bold,
			BricolageGrotesque_600SemiBold,
			BricolageGrotesque_700Bold,
			BricolageGrotesque_800ExtraBold,
		};

export const fontFamily = {
	body: "Figtree_400Regular",
	label: "Figtree_500Medium",
	button: "Figtree_600SemiBold",
	strong: "Figtree_700Bold",
	heading: "BricolageGrotesque_600SemiBold",
	title: "BricolageGrotesque_700Bold",
	display: "BricolageGrotesque_800ExtraBold",
} as const;
