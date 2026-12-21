import {
	addNotificationResponseReceivedListener,
	clearLastNotificationResponse,
	getLastNotificationResponse,
	type NotificationResponse,
} from "expo-notifications";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect } from "react";

import { useMeNavigation } from "@/common/features/viewer/use-viewer";
import { isTvBuild } from "@/common/lib/build-variant";
import { detach } from "@/common/lib/detach";
import { inAppRouteFromPushLink } from "@/common/lib/notification-link";
import { useUpdateBackgroundCheck } from "@/platforms/phone/features/app-update/background";
import { usePushRegistration } from "@/platforms/phone/features/notifications/push/use-push-registration";

import { ensureNotificationChannels } from "./notifications";

function notificationUrl(response: NotificationResponse, navigation: Parameters<typeof inAppRouteFromPushLink>[1]): string | undefined {
	const data = response.notification.request.content.data;
	const url = data?.url;
	return inAppRouteFromPushLink(url, navigation) ?? inAppRouteFromPushLink(data?.link, navigation);
}

function useNotificationRouting(): void {
	const router = useRouter();
	const { navigation } = useMeNavigation();
	useEffect(() => {
		const open = (response: NotificationResponse): void => {
			const url = notificationUrl(response, navigation);
			if (url !== undefined) router.push(url);
			clearLastNotificationResponse();
		};
		const last = getLastNotificationResponse();
		if (last !== null) open(last);
		const subscription = addNotificationResponseReceivedListener(open);
		return () => subscription.remove();
	}, [navigation, router]);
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
