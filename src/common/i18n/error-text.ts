import { NetworkError, ReelVaultError, TimeoutError } from "@reelvault/sdk/client";
import { ERROR_CODES, type ErrorCode } from "@reelvault/sdk/common";

import { t } from "@/common/i18n/messages";
import { isTlsCertificateError } from "@/common/lib/network-errors";

const KNOWN_SERVER_ERROR_TEXT: Partial<Record<ErrorCode, () => string>> = {
	"profile.playback_blocked": () => t().profilePlaybackBlocked(),
	"profile.downloads_blocked": () => t().profileDownloadsBlocked(),
	"permission.denied": () => t().actionNotAllowed(),
	"profile.switch_locked": () => t().profileSwitchLocked(),
	"profile.pin_required": () => t().pinRequired(),
	"profile.name_conflict": () => t().profileNameTaken(),
	"auth.invalid_current_password": () => t().errorPasswordIncorrect(),
	"auth.user_banned": () => t().errorAccountBanned(),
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
	if (error.code === ERROR_CODES.authWeakPassword) {
		return error.params?.reason === "common" ? t().errorPasswordTooCommon() : t().errorPasswordTooWeak();
	}
	if (error.code === ERROR_CODES.profilePinInvalid) {
		const attempts = error.params?.attemptsRemaining;
		return typeof attempts === "number" ? t().pinIncorrectAttempts(attempts) : t().pinIncorrect();
	}
	if (error.code === ERROR_CODES.profilePinLocked) {
		const retryAfterSeconds = error.params?.retryAfterSeconds;
		return typeof retryAfterSeconds === "number" ? t().pinLockedRetryAfter(retryAfterSeconds) : t().pinLocked();
	}
	if (error.code === ERROR_CODES.rateLimitExceeded) {
		const retryAfterSeconds = error.params?.retryAfterSeconds;
		return typeof retryAfterSeconds === "number" ? t().errorRateLimitedRetryAfter(retryAfterSeconds) : t().errorRateLimited();
	}
	return KNOWN_SERVER_ERROR_TEXT[error.code]?.();
}

/**
 * The explanation for a refused server action decision, by its stable code. A code the
 * catalog does not know yet falls back to the generic denial, never the raw code.
 */
export function translateActionCode(code: ErrorCode | undefined): string {
	const text = code === undefined ? undefined : KNOWN_SERVER_ERROR_TEXT[code]?.();
	return text ?? t().actionNotAllowed();
}

export function translateError(error: unknown, fallback = t().errorGeneric()): string {
	if (error instanceof NetworkError) {
		return isTlsCertificateError(error) ? t().errorCertificate() : t().errorNetwork();
	}
	if (error instanceof TimeoutError) return t().errorNetwork();
	return translateKnownServerError(error) ?? fallback;
}
