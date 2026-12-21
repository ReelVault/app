import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { fontFamily } from "@/common/lib/fonts";
import { initialsOf } from "@/common/lib/initials";
import { useTheme } from "@/common/lib/theme-context";
import { AppText } from "@/platforms/phone/ui/app-text";
import { radius } from "@/platforms/phone/ui/tokens";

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

export function Avatar({ uri, name, size = 48, recyclingKey }: AvatarProps) {
	const { colors } = useTheme();
	const [failedUri, setFailedUri] = useState<string>();
	const failed = uri !== undefined && failedUri === uri;
	const initials = initialsOf(name);
	return (
		<View style={[styles.circle, { width: size, height: size, backgroundColor: colors.surfaceElevated }]}>
			{uri && !failed ? (
				<Image
					source={{ uri }}
					style={styles.image}
					contentFit="cover"
					transition={{ duration: 120, skipOnCacheHit: "all" }}
					recyclingKey={recyclingKey}
					cachePolicy="memory-disk"
					onError={() => setFailedUri(uri)}
				/>
			) : (
				<AppText style={{ fontSize: size * 0.36, fontFamily: fontFamily.title, color: colors.textPrimary }}>{initials}</AppText>
			)}
		</View>
	);
}
