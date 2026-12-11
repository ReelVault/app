import { useSessionStore } from "@/common/features/session/session-store";
import { t } from "@/common/i18n/messages";
import { resolveAssetUrl } from "@/common/lib/asset-url";

/**
 * The signed-in identity behind the profile headers: the active profile
 * and account, resolved against the connected server. Screens keep their
 * own avatar/text components and rendering choices (the phone header
 * always renders the server line, the TV header only when `serverLabel`
 * is set); this hook owns the selectors and the derived labels.
 */
export function useProfileIdentity() {
	const user = useSessionStore((state) => state.user);
	const activeProfile = useSessionStore((state) => state.activeProfile);
	const serverUrl = useSessionStore((state) => state.serverUrl);
	return {
		serverUrl,
		avatarUri: resolveAssetUrl(serverUrl, activeProfile?.avatarUrl),
		avatarName: activeProfile?.name ?? "?",
		displayName: activeProfile?.name ?? "—",
		policyName: activeProfile?.policy.name,
		email: user?.email ?? "",
		serverLabel: serverUrl ? t().serverLabel(serverUrl) : undefined,
	};
}
