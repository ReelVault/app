interface OfflineBannerInput {
	online: boolean;
	serverUnreachable: boolean;
	savedLibrary: boolean;
}

export function offlineBannerVisible({ online, serverUnreachable, savedLibrary }: OfflineBannerInput): boolean {
	return !online || (serverUnreachable && savedLibrary);
}
