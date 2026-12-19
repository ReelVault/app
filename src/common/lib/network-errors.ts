// Native fetch implementations wrap the transport failure in a generic TypeError; the
// TLS/certificate detail survives on the error chain (cause/code/message). This is a
// best-effort heuristic: localized native messages without a recognizable token or code
// fall back to the generic network error.
const TLS_CERTIFICATE_PATTERN =
	/certificate|self[- ]signed|unable to verify|trust anchor|not trusted|sslhandshake|ssl peer|tls handshake|err_cert|err_ssl|certpathvalidator|hostname mismatch|ssl_error|peer certificate|unknown ca/i;

// Common NSURLError certificate codes (-1200 secure connection failed through -1206
// client certificate required) when the platform preserves a numeric code.
const CERTIFICATE_ERROR_CODES = new Set([-1200, -1201, -1202, -1203, -1204, -1205, -1206]);

const ERROR_FIELDS = ["name", "message", "code", "errno", "errorCode"] as const;
const INTEGER_STRING_PATTERN = /^-?\d+$/;
const MAX_ERROR_DEPTH = 12;

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function matchesCertificateValue(value: unknown): boolean {
	if (typeof value === "string") {
		if (TLS_CERTIFICATE_PATTERN.test(value)) return true;
		const trimmed = value.trim();
		return INTEGER_STRING_PATTERN.test(trimmed) && CERTIFICATE_ERROR_CODES.has(Number(trimmed));
	}
	return typeof value === "number" && CERTIFICATE_ERROR_CODES.has(value);
}

/** True when a failed request is a TLS certificate problem rather than an unreachable host. */
export function isTlsCertificateError(error: unknown): boolean {
	const seen = new Set<object>();
	const queue: unknown[] = [error];
	let visited = 0;
	while (queue.length > 0 && visited < MAX_ERROR_DEPTH) {
		const current = queue.shift();
		visited += 1;
		if (typeof current === "string") {
			if (matchesCertificateValue(current)) return true;
			continue;
		}
		if (!isRecord(current)) continue;
		if (seen.has(current)) continue;
		seen.add(current);
		for (const field of ERROR_FIELDS) {
			if (matchesCertificateValue(current[field])) return true;
		}
		if (current.cause !== undefined) queue.push(current.cause);
		if (Array.isArray(current.errors)) {
			for (const nested of current.errors) queue.push(nested);
		}
	}
	return false;
}
