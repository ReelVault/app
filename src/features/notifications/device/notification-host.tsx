import {
	addNotificationResponseReceivedListener,
	clearLastNotificationResponse,
	getLastNotificationResponse,
	type NotificationResponse,
} from "expo-notifications";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect } from "react";
import { useUpdateBackgroundCheck } from "@/features/app-update/background";
import { inAppRouteFromPushLink } from "@/features/notifications/push/push-link";
import { usePushRegistration } from "@/features/notifications/push/use-push-registration";
import { isTvBuild } from "@/lib/build-variant";
import { detach } from "@/lib/detach";
import { ensureNotificationChannels } from "./notifications";

function notificationUrl(response: NotificationResponse): string | undefined {
	const data = response.notification.request.content.data;
	const url = data?.url;
	if (typeof url === "string" && url.startsWith("/")) return url;
	return inAppRouteFromPushLink(data?.link);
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
