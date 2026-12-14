import { routeMetaForPathname } from "@/common/lib/route-manifest";

// Server-supplied notification links may only open routes the manifest marks pushLink.
export function inAppRouteFromPushLink(link: unknown): string | undefined {
	if (typeof link !== "string") return undefined;
	if (!link.startsWith("/") || link.startsWith("//") || link.includes("\\")) return undefined;
	return routeMetaForPathname("phone", link)?.pushLink === true ? link : undefined;
}
