import { ERROR_CODES } from "@reelvault/sdk/common";

export type PushStatus =
	| { readonly kind: "idle" }
	| { readonly kind: "unsupported" }
	| { readonly kind: "permissionDenied" }
	| { readonly kind: "registering" }
	| { readonly kind: "registered"; readonly serverId: string; readonly profileId: string | undefined; readonly deviceId: string }
	| { readonly kind: "refused"; readonly code: string }
	| { readonly kind: "error" };

export interface PushStatusMessages {
	settingsPushStatusRegistered: () => string;
	settingsPushStatusRegistering: () => string;
	settingsPushStatusPermissionDenied: () => string;
	settingsPushStatusUnsupported: () => string;
	settingsPushStatusRefusedDisabled: () => string;
	settingsPushStatusRefusedLimit: () => string;
	settingsPushStatusRefused: (code: string) => string;
	settingsPushStatusError: () => string;
}

export interface PushStatusText {
	readonly message: string;
	readonly canRetry: boolean;
}

function isText(value: unknown): value is string {
	return typeof value === "string" && value.length > 0;
}

export function parsePushStatus(value: unknown): PushStatus | undefined {
	if (typeof value !== "object" || value === null || !("kind" in value)) return undefined;
	const kind = value.kind;
	switch (kind) {
		case "idle":
		case "unsupported":
		case "permissionDenied":
		case "registering":
		case "error":
			return { kind };
		case "registered": {
			const serverId = "serverId" in value ? value.serverId : undefined;
			const deviceId = "deviceId" in value ? value.deviceId : undefined;
			const profileId = "profileId" in value ? value.profileId : undefined;
			if (isText(serverId) && isText(deviceId) && (profileId === undefined || isText(profileId))) {
				return { kind, serverId, profileId, deviceId };
			}
			return undefined;
		}
		case "refused": {
			const code = "code" in value ? value.code : undefined;
			return isText(code) ? { kind, code } : undefined;
		}
		default:
			return undefined;
	}
}

export interface PushStatusIdentity {
	readonly serverId: string | undefined;
	readonly profileId: string | undefined;
}

/** A completed registration belongs only to the server and profile it was registered for. */
export function scopePushStatus(status: PushStatus, identity: PushStatusIdentity): PushStatus {
	if (status.kind !== "registered") return status;
	if (status.serverId !== identity.serverId || status.profileId !== identity.profileId) return { kind: "registering" };
	return status;
}

export function migratePushStatusState(persistedState: unknown): { status: PushStatus } {
	const status =
		typeof persistedState === "object" && persistedState !== null && "status" in persistedState
			? parsePushStatus(persistedState.status)
			: undefined;
	return { status: status ?? { kind: "idle" } };
}

export function pushStatusText(status: PushStatus, messages: PushStatusMessages): PushStatusText | undefined {
	switch (status.kind) {
		case "idle":
			return undefined;
		case "registering":
			return { message: messages.settingsPushStatusRegistering(), canRetry: false };
		case "registered":
			return { message: messages.settingsPushStatusRegistered(), canRetry: false };
		case "permissionDenied":
			return { message: messages.settingsPushStatusPermissionDenied(), canRetry: true };
		case "unsupported":
			return { message: messages.settingsPushStatusUnsupported(), canRetry: true };
		case "refused":
			if (status.code === ERROR_CODES.notificationsPushDisabled) {
				return { message: messages.settingsPushStatusRefusedDisabled(), canRetry: true };
			}
			if (status.code === ERROR_CODES.notificationsPushDeviceLimit) {
				return { message: messages.settingsPushStatusRefusedLimit(), canRetry: true };
			}
			return { message: messages.settingsPushStatusRefused(status.code), canRetry: true };
		case "error":
			return { message: messages.settingsPushStatusError(), canRetry: true };
		default:
			return undefined;
	}
}
