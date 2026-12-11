export type UpdateFailure = "network" | "storage" | "download" | "verify" | "install" | "unsupported";

export class UpdateError extends Error {
	readonly failure: UpdateFailure;

	constructor(failure: UpdateFailure, message: string) {
		super(message);
		this.name = "UpdateError";
		this.failure = failure;
	}
}

export function updateFailureOf(error: unknown): UpdateFailure {
	return error instanceof UpdateError ? error.failure : "download";
}
