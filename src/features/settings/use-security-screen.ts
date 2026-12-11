import { useState } from "react";
import { reelvault } from "@/client/runtime";
import { showToast } from "@/components/ui/toast-store";
import { useSessionStore } from "@/features/session/session-store";
import { useChangePassword } from "@/features/settings/hooks";
import { translateError } from "@/i18n/error-text";
import { t } from "@/i18n/messages";
import { withBusy } from "@/lib/async";
import { detach } from "@/lib/detach";

const MIN_PASSWORD_LENGTH = 8;

interface SecurityScreenOptions {
	separateErrors?: boolean;
	clearBackupCodesOnDisable?: boolean;
}

type SecurityPhase = "disabled" | "enabled" | "enrolling";

function phaseOf(twoFactorEnabled: boolean, totpUri: string | undefined): SecurityPhase {
	if (twoFactorEnabled) return "enabled";
	if (totpUri) return "enrolling";
	return "disabled";
}

/**
 * Shared state of the phone and TV security screens: the password-change
 * validation, the two-factor enable/verify/disable/generate-codes flows and
 * their busy and error state. Each platform renders it with its own controls.
 *
 * The options encode the two screens' real divergences instead of unifying
 * them: by default the password and two-factor flows share one `error`
 * (phone) and disabling two-factor keeps any shown backup codes, while
 * `separateErrors` keeps `passwordError` and `twoFactorError` apart (TV) and
 * `clearBackupCodesOnDisable` clears the codes on disable (TV). The TV
 * screen renders only the `enabled`/`disabled` phases and never wires
 * `enable`/`verify`, so it has no enrolment UI and those calls are
 * unreachable from it, exactly as before.
 */
export function useSecurityScreen(options: SecurityScreenOptions = {}) {
	const user = useSessionStore((state) => state.user);
	const refresh = useSessionStore((state) => state.refresh);
	const changePassword = useChangePassword();
	const [password, setPassword] = useState("");
	const [currentPassword, setCurrentPassword] = useState("");
	const [newPassword, setNewPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [totpCode, setTotpCode] = useState("");
	const [totpUri, setTotpUri] = useState<string | undefined>();
	const [backupCodes, setBackupCodes] = useState<string[] | undefined>();
	const [busy, setBusy] = useState(false);
	const [sharedError, setSharedError] = useState<string | undefined>();
	const [passwordErrorState, setPasswordErrorState] = useState<string | undefined>();
	const [twoFactorErrorState, setTwoFactorErrorState] = useState<string | undefined>();
	const [disablePassword, setDisablePassword] = useState("");

	const separateErrors = options.separateErrors === true;
	const clearBackupCodesOnDisable = options.clearBackupCodesOnDisable === true;
	const twoFactorEnabled = user?.twoFactorEnabled === true;
	const phase = phaseOf(twoFactorEnabled, totpUri);

	const setPasswordError = (next: string | undefined): void => {
		if (separateErrors) {
			setPasswordErrorState(next);
		} else {
			setSharedError(next);
		}
	};

	const setTwoFactorError = (next: string | undefined): void => {
		if (separateErrors) {
			setTwoFactorErrorState(next);
		} else {
			setSharedError(next);
		}
	};

	const error = separateErrors ? (passwordErrorState ?? twoFactorErrorState) : sharedError;
	const passwordError = separateErrors ? passwordErrorState : sharedError;
	const twoFactorError = separateErrors ? twoFactorErrorState : sharedError;

	const runTwoFactor = (action: () => Promise<void>): void => {
		setTwoFactorError(undefined);
		detach(
			withBusy(setBusy, async () => {
				try {
					await action();
				} catch (actionError) {
					setTwoFactorError(translateError(actionError));
				}
			}),
		);
	};

	const submitPasswordChange = (): void => {
		setPasswordError(undefined);
		if (newPassword.length < MIN_PASSWORD_LENGTH) {
			setPasswordError(t().errorGeneric());
			return;
		}
		if (newPassword !== confirmPassword) {
			setPasswordError(t().securityPasswordMismatch());
			return;
		}
		changePassword.mutate(
			{ currentPassword, newPassword },
			{
				onSuccess: () => {
					setCurrentPassword("");
					setNewPassword("");
					setConfirmPassword("");
					showToast(t().securityPasswordChanged(), "success");
				},
				onError: (mutationError) => {
					setPasswordError(translateError(mutationError));
				},
			},
		);
	};

	const generateCodes = (): void => {
		runTwoFactor(async () => {
			const result = await reelvault.auth.generateBackupCodes(disablePassword);
			setBackupCodes(result.backupCodes);
			setDisablePassword("");
		});
	};

	const enable = (): void => {
		runTwoFactor(async () => {
			const result = await reelvault.auth.enableTwoFactor(password);
			setTotpUri(result.totpURI);
			setBackupCodes(result.backupCodes);
			setPassword("");
		});
	};

	const verify = (): void => {
		runTwoFactor(async () => {
			await reelvault.auth.verifyTotp(totpCode);
			setTotpUri(undefined);
			setBackupCodes(undefined);
			setTotpCode("");
			await refresh();
		});
	};

	const disable = (): void => {
		runTwoFactor(async () => {
			await reelvault.auth.disableTwoFactor(disablePassword);
			setDisablePassword("");
			if (clearBackupCodesOnDisable) setBackupCodes(undefined);
			await refresh();
		});
	};

	return {
		phase,
		twoFactorEnabled,
		busy,
		error,
		passwordError,
		twoFactorError,
		password,
		setPassword,
		currentPassword,
		setCurrentPassword,
		newPassword,
		setNewPassword,
		confirmPassword,
		setConfirmPassword,
		totpCode,
		setTotpCode,
		totpUri,
		backupCodes,
		disablePassword,
		setDisablePassword,
		changePassword,
		submitPasswordChange,
		submit: submitPasswordChange,
		enable,
		verify,
		disable,
		generateCodes,
	};
}
