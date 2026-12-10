import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { fontFamily } from "@/lib/fonts";
import { radius } from "@/lib/theme";
import { useTheme } from "@/lib/theme-context";
import { AppText } from "./app-text";

const styles = StyleSheet.create({
	circle: {
		alignItems: "center",
		justifyContent: "center",
		overflow: "hidden",
		borderRadius: radius.full,
	},
	image: {
		width: "100%",
		height: "100%",
	},
});

interface AvatarProps {
	uri?: string;
	name: string;
	size?: number;
	recyclingKey?: string;
}

const WHITESPACE_SPLIT_REGEX = /\s+/;

export function Avatar({ uri, name, size = 48, recyclingKey }: AvatarProps) {
	const { colors } = useTheme();
	const [failedUri, setFailedUri] = useState<string>();
	const failed = uri !== undefined && failedUri === uri;
	const initials = name
		.split(WHITESPACE_SPLIT_REGEX)
		.slice(0, 2)
		.map((part) => part.charAt(0).toUpperCase())
		.join("");
	return (
		<View style={[styles.circle, { width: size, height: size, backgroundColor: colors.surfaceElevated }]}>
			{uri && !failed ? (
				<Image
					source={{ uri }}
					style={styles.image}
					contentFit="cover"
					transition={120}
					recyclingKey={recyclingKey}
					onError={() => setFailedUri(uri)}
				/>
			) : (
				<AppText style={{ fontSize: size * 0.36, fontFamily: fontFamily.title, color: colors.textPrimary }}>{initials}</AppText>
			)}
		</View>
	);
}
