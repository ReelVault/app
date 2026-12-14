import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import { t } from "@/common/i18n/messages";

const KNOWN_SERVER_ERROR_TEXT: Readonly<Record<string, () => string>> = {
	"profile.switch_locked": () => t().profileSwitchLocked(),
	"profile.name_conflict": () => t().profileNameTaken(),
	"auth.invalid_current_password": () => t().errorPasswordIncorrect(),
	"auth.two_factor.invalid_password": () => t().errorPasswordIncorrect(),
	"auth.two_factor.invalid_code": () => t().totpInvalidCode(),
	"auth.two_factor.invalid_backup_code": () => t().totpInvalidCode(),
	"quick_connect.code_requires_authorize": () => t().quickConnectCodeRequiresAuthorize(),
	"quick_connect.code_requires_redeem": () => t().quickConnectCodeRequiresRedeem(),
	"quick_connect.code_invalid": () => t().quickConnectCodeInvalid(),
	"quick_connect.voucher_invalid": () => t().quickConnectCodeInvalid(),
	"quick_connect.code_already_used": () => t().quickConnectCodeAlreadyUsed(),
	"quick_connect.voucher_already_used": () => t().quickConnectCodeAlreadyUsed(),
};

export function translateKnownServerError(error: unknown): string | undefined {
	if (!(error instanceof ReelVaultError) || error.code === undefined) return undefined;
	if (error.code === "profile.pin_invalid") {
		const attempts = error.params?.attemptsRemaining;
		return typeof attempts === "number" ? t().pinIncorrectAttempts(attempts) : t().pinIncorrect();
	}
	return KNOWN_SERVER_ERROR_TEXT[error.code]?.();
}

export function translateError(error: unknown, fallback = t().errorGeneric()): string {
	if (error instanceof NetworkError || error instanceof TimeoutError) return t().errorNetwork();
	return translateKnownServerError(error) ?? fallback;
}
