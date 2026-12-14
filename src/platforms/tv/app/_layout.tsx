import { usePathname } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useSessionStore } from "@/common/features/session/session-store";
import { AppRoot, AppStack } from "@/common/ui/app-root";
import { TvFocusRegion } from "@/platforms/tv/ui/tv-focus-region";
import { TvOfflineBanner } from "@/platforms/tv/ui/tv-offline-banner";
import { TvSideRail } from "@/platforms/tv/ui/tv-side-rail";
import { TvToastHost } from "@/platforms/tv/ui/tv-toast";

const FULLSCREEN_ROUTES = ["/player", "/offline-player"] as const;

function isFullscreenRoute(pathname: string): boolean {
	return FULLSCREEN_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

/** The rail stays on every screen of a signed-in session except fullscreen playback. */
function PersistentRail() {
	const status = useSessionStore((state) => state.status);
	const pathname = usePathname();
	if (status !== "ready" || isFullscreenRoute(pathname)) return null;
	return <TvSideRail />;
}

function ContentRegion({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	return (
		<TvFocusRegion page={pathname} style={{ flex: 1 }}>
			{children}
		</TvFocusRegion>
	);
}

export default function TvLayout() {
	return (
		<AppRoot>
			<View style={{ flex: 1 }}>
				<ContentRegion>
					<AppStack
						extras={
							<>
								<TvOfflineBanner />
								<TvToastHost />
							</>
						}
					/>
				</ContentRegion>
				<PersistentRail />
			</View>
		</AppRoot>
	);
}
