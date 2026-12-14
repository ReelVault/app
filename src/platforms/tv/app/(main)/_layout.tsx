import { Slot, useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { useSessionStore } from "@/common/features/session/session-store";
import { tvColors } from "@/platforms/tv/ui/tv-theme";

export default function TvMainLayout() {
	const hydrated = useSessionStore((state) => state.hydrated);
	const identity = useSessionStore((state) => state.identity);
	const expiry = useSessionStore((state) => state.expiry);
	const router = useRouter();

	useEffect(() => {
		if (!hydrated) return;
		// Degraded availability stays in the main area: cached queries render, mutations gate themselves off.
		if (identity !== "ready" || expiry !== "valid") router.replace("/");
	}, [hydrated, identity, expiry, router]);

	return (
		<View style={{ flex: 1, backgroundColor: tvColors.background }}>
			<Slot />
		</View>
	);
}
