import { Slot, useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { useSessionStore } from "@/common/features/session/session-store";
import { TvSideRail } from "@/platforms/tv/ui/tv-side-rail";
import { tvColors } from "@/platforms/tv/ui/tv-theme";

export default function TvMainLayout() {
	const status = useSessionStore((state) => state.status);
	const router = useRouter();

	useEffect(() => {
		if (status === "boot") return;
		if (status !== "ready") router.replace("/");
	}, [status, router]);

	return (
		<View style={{ flex: 1, backgroundColor: tvColors.background }}>
			<Slot />
			<TvSideRail />
		</View>
	);
}
