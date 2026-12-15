import { isPageVisible, type RouteNavigation, type RouteSurface, routeMetaForPathname } from "@/common/lib/route-manifest";

// Server-supplied notification links may only open routes the manifest marks pushLink
// and the server's navigation offers on the surface; without navigation (offline or
// still loading) the manifest alone decides, as before.
export function inAppRouteFromPushLink(
	link: unknown,
	navigation?: RouteNavigation | null,
	surface: RouteSurface = "phone",
): string | undefined {
	if (typeof link !== "string") return undefined;
	if (!link.startsWith("/") || link.startsWith("//") || link.includes("\\")) return undefined;
	const meta = routeMetaForPathname(surface, link);
	if (!meta?.pushLink) return undefined;
	return isPageVisible(navigation, meta.pageId) ? link : undefined;
}
