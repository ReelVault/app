export interface BackOrRouter {
	canGoBack: () => boolean;
	back: () => void;
	replace: (href: string) => void;
}

/** Back when there is history (cold deep links have none), otherwise replace with the fallback. */
export function backOr(router: BackOrRouter, fallback: string): void {
	if (router.canGoBack()) router.back();
	else router.replace(fallback);
}
