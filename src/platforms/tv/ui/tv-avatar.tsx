import { Image } from "expo-image";
import { useState } from "react";
import { Text, View } from "react-native";

import { fontFamily } from "@/common/lib/fonts";
import { initialsOf } from "@/common/lib/initials";

import { tvColors } from "./tokens";

const INITIALS_FONT_RATIO = 0.36;

export interface TvAvatarProps {
	uri?: string;
	name: string;
	size: number;
	recyclingKey?: string;
}

export function TvAvatar({ uri, name, size, recyclingKey }: TvAvatarProps) {
	const [failedUri, setFailedUri] = useState<string>();
	const showImage = uri !== undefined && uri !== failedUri;
	const initials = initialsOf(name);
	return (
		<View
			style={{
				width: size,
				height: size,
				borderRadius: size / 2,
				overflow: "hidden",
				alignItems: "center",
				justifyContent: "center",
				backgroundColor: tvColors.surfaceElevated,
			}}
		>
			{showImage ? (
				<Image
					source={{ uri }}
					style={{ width: "100%", height: "100%" }}
					contentFit="cover"
					cachePolicy="memory-disk"
					transition={{ duration: 120, skipOnCacheHit: "all" }}
					allowDownscaling
					recyclingKey={recyclingKey}
					onError={() => setFailedUri(uri)}
				/>
			) : (
				<Text
					allowFontScaling={false}
					style={{ fontSize: size * INITIALS_FONT_RATIO, fontFamily: fontFamily.title, color: tvColors.textPrimary }}
				>
					{initials}
				</Text>
			)}
		</View>
	);
}
