import {
	addNotificationResponseReceivedListener,
	clearLastNotificationResponse,
	getLastNotificationResponse,
	type NotificationResponse,
} from "expo-notifications";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect } from "react";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import { useUpdateBackgroundCheck } from "@/platforms/phone/features/app-update/background";
import { inAppRouteFromPushLink } from "@/platforms/phone/features/notifications/push/push-link";
import { usePushRegistration } from "@/platforms/phone/features/notifications/push/use-push-registration";
import { ensureNotificationChannels } from "./notifications";

function notificationUrl(response: NotificationResponse): string | undefined {
	const data = response.notification.request.content.data;
	const url = data?.url;
	return inAppRouteFromPushLink(url) ?? inAppRouteFromPushLink(data?.link);
}

function useNotificationRouting(): void {
	const router = useRouter();
	useEffect(() => {
		const open = (response: NotificationResponse): void => {
			const url = notificationUrl(response);
			if (url !== undefined) router.push(url);
			clearLastNotificationResponse();
		};
		const last = getLastNotificationResponse();
		if (last !== null) open(last);
		const subscription = addNotificationResponseReceivedListener(open);
		return () => subscription.remove();
	}, [router]);
}

function PhoneNotificationHost(): ReactNode {
	useNotificationRouting();
	useUpdateBackgroundCheck();
	usePushRegistration();
	useEffect(() => {
		detach(ensureNotificationChannels());
	}, []);
	return null;
}

export function DeviceNotificationHost(): ReactNode {
	if (isTvBuild) return null;
	return <PhoneNotificationHost />;
}
