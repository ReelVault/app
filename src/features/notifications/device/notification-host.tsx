import {
	addNotificationResponseReceivedListener,
	clearLastNotificationResponse,
	getLastNotificationResponse,
	type NotificationResponse,
} from "expo-notifications";
import { useRouter } from "expo-router";
import { type ReactNode, useEffect } from "react";
import { useUpdateBackgroundCheck } from "@/features/app-update/background";
import { isTvBuild } from "@/lib/build-variant";
import { detach } from "@/lib/detach";
import { ensureNotificationChannels } from "./notifications";

function notificationUrl(response: NotificationResponse): string | undefined {
	const url = response.notification.request.content.data?.url;
	return typeof url === "string" && url.startsWith("/") ? url : undefined;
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
	useEffect(() => {
		detach(ensureNotificationChannels());
	}, []);
	return null;
}

export function DeviceNotificationHost(): ReactNode {
	if (isTvBuild) return null;
	return <PhoneNotificationHost />;
}
