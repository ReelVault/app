import { t } from "@/common/i18n/messages";

import type { UpdateFailure } from "./errors";

const MESSAGES: Record<UpdateFailure, () => string> = {
	storage: () => t().updatesStorageFailed(),
	verify: () => t().updatesVerifyFailed(),
	install: () => t().updatesInstallFailed(),
	unsupported: () => t().updatesInstallUnsupported(),
	network: () => t().updatesDownloadFailed(),
	download: () => t().updatesDownloadFailed(),
};

export function updateFailureMessage(failure: UpdateFailure): string {
	return MESSAGES[failure]();
}
