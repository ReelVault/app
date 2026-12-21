import { type ErrorBoundaryProps, usePathname } from "expo-router";
import type { ReactNode } from "react";
import { View } from "react-native";

import { useSessionStore } from "@/common/features/session/session-store";
import { routeMetaForPathname } from "@/common/lib/route-manifest";
import { AppRoot, AppStack } from "@/common/ui/app-root";
import { AppRouteErrorBoundary } from "@/common/ui/app-route-error-boundary";
import { TvFocusRegion } from "@/platforms/tv/ui/tv-focus-region";
import { TvOfflineBanner } from "@/platforms/tv/ui/tv-offline-banner";
import { TvSideRail } from "@/platforms/tv/ui/tv-side-rail";
import { TvToastHost } from "@/platforms/tv/ui/tv-toast";

/** The rail stays on every screen of a signed-in session except fullscreen playback. */
function PersistentRail() {
	const identity = useSessionStore((state) => state.identity);
	const expiry = useSessionStore((state) => state.expiry);
	const pathname = usePathname();
	if (identity !== "ready" || expiry !== "valid" || routeMetaForPathname("tv", pathname)?.chrome !== "rail") return null;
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

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
	return <AppRouteErrorBoundary error={error} retry={retry} />;
}

export default function TvLayout() {
	return (
		<AppRoot>
			<View style={{ flex: 1 }}>
				<ContentRegion>
					<AppStack
						surface="tv"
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
