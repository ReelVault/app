import { useState } from "react";

import { useSessionStore } from "@/common/features/session/session-store";
import { withBusy } from "@/common/lib/async";
import { detach } from "@/common/lib/detach";

interface LogoutConfirmOptions {
	/**
	 * Hide the confirmation after logout resolves (default). The TV
	 * profiles screen passes false: there the panel stays until the
	 * anonymous status replaces the screen with login, so the picker
	 * view never flashes in between.
	 */
	closeOnLogout?: boolean;
}

/**
 * The logout confirmation flow shared by the phone dialog and the TV
 * confirm panel. Screens own the presentation and decide how `loggingOut`
 * is shown (button/dialog loading, a loading line, or not at all).
 */
export function useLogoutConfirm(options: LogoutConfirmOptions = {}) {
	const { closeOnLogout = true } = options;
	const logout = useSessionStore((state) => state.logout);
	const [visible, setVisible] = useState(false);
	const [loggingOut, setLoggingOut] = useState(false);

	const request = (): void => {
		setVisible(true);
	};
	const cancel = (): void => {
		setVisible(false);
	};
	const confirm = (): void => {
		detach(
			withBusy(setLoggingOut, async () => {
				await logout();
				if (closeOnLogout) setVisible(false);
			}),
		);
	};

	return { visible, loggingOut, request, cancel, confirm };
}
