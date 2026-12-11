import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import { t } from "@/common/i18n/messages";

export function translateKnownServerError(error: unknown): string | undefined {
	if (!(error instanceof ReelVaultError) || error.code === undefined) return undefined;
	switch (error.code) {
		case "profile.pin_invalid": {
			const attempts = error.params?.attemptsRemaining;
			return typeof attempts === "number" ? t().pinIncorrectAttempts(attempts) : t().pinIncorrect();
		}
		case "profile.switch_locked":
			return t().profileSwitchLocked();
		case "profile.name_conflict":
			return t().profileNameTaken();
		case "auth.invalid_current_password":
		case "auth.two_factor.invalid_password":
			return t().errorPasswordIncorrect();
		case "auth.two_factor.invalid_code":
		case "auth.two_factor.invalid_backup_code":
			return t().totpInvalidCode();
		case "quick_connect.code_requires_authorize":
			return t().quickConnectCodeRequiresAuthorize();
		case "quick_connect.code_requires_redeem":
			return t().quickConnectCodeRequiresRedeem();
		case "quick_connect.code_invalid":
		case "quick_connect.voucher_invalid":
			return t().quickConnectCodeInvalid();
		case "quick_connect.code_already_used":
		case "quick_connect.voucher_already_used":
			return t().quickConnectCodeAlreadyUsed();
		default:
			return undefined;
	}
}

export function translateError(error: unknown, fallback = t().errorGeneric()): string {
	if (error instanceof NetworkError || error instanceof TimeoutError) return t().errorNetwork();
	return translateKnownServerError(error) ?? fallback;
}
