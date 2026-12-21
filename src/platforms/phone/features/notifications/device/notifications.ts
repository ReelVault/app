import {
	AndroidImportance,
	getPermissionsAsync,
	IosAuthorizationStatus,
	type NotificationContentInput,
	requestPermissionsAsync,
	scheduleNotificationAsync,
	setNotificationChannelAsync,
	setNotificationHandler,
} from "expo-notifications";
import { Platform } from "react-native";

import { LocalKvPersistentStore } from "@/common/api/local-kv";
import { t } from "@/common/i18n/messages";
import { isTvBuild } from "@/common/lib/build-variant";

import type { DeviceNotificationCategory } from "./categories";
import { createDeliveredKeys } from "./delivered-keys";
import { ensureNotificationSettingsLoaded, useDeviceNotificationSettings } from "./settings";

export type NotificationPermissionStatus = "granted" | "denied" | "undetermined";

const UPDATE_CHANNEL_ID = "updates";
const LIBRARY_CHANNEL_ID = "library";
const SYSTEM_CHANNEL_ID = "system";
const SECURITY_CHANNEL_ID = "security";
const LIGHT_COLOR = "#50F483";
const DELIVERED_PREFIX = "device-notification.delivered.";
const DELIVERED_KEYS_KEY = "device-notification.delivered-keys";
const deliveredStore = new LocalKvPersistentStore();
const deliveredKeys = createDeliveredKeys(deliveredStore, {
	keysKey: DELIVERED_KEYS_KEY,
	legacyPrefix: DELIVERED_PREFIX,
	limit: 200,
});

interface ChannelDefinition {
	id: string;
	name: () => string;
	importance: AndroidImportance;
	defaultSound: boolean;
}

const CHANNELS: readonly ChannelDefinition[] = [
	{
		id: UPDATE_CHANNEL_ID,
		name: () => t().notificationsChannelUpdates(),
		importance: AndroidImportance.HIGH,
		defaultSound: true,
	},
	{
		id: LIBRARY_CHANNEL_ID,
		name: () => t().notificationsChannelLibrary(),
		importance: AndroidImportance.DEFAULT,
		defaultSound: false,
	},
	{ id: SYSTEM_CHANNEL_ID, name: () => t().notificationsChannelSystem(), importance: AndroidImportance.DEFAULT, defaultSound: false },
	{
		id: SECURITY_CHANNEL_ID,
		name: () => t().notificationsChannelSecurity(),
		importance: AndroidImportance.HIGH,
		defaultSound: true,
	},
];

if (!isTvBuild) {
	setNotificationHandler({
		handleNotification: () =>
			Promise.resolve({
				shouldShowBanner: true,
				shouldShowList: true,
				shouldPlaySound: true,
				shouldSetBadge: false,
			}),
	});
}

const CHANNEL_IDS: Record<DeviceNotificationCategory, "updates" | "library" | "system" | "security"> = {
	updates: UPDATE_CHANNEL_ID,
	library: LIBRARY_CHANNEL_ID,
	system: SYSTEM_CHANNEL_ID,
	security: SECURITY_CHANNEL_ID,
};

function channelIdFor(category: DeviceNotificationCategory): "updates" | "library" | "system" | "security" {
	return CHANNEL_IDS[category];
}

export async function ensureNotificationChannels(): Promise<void> {
	if (isTvBuild || Platform.OS !== "android") return;
	await Promise.all(
		CHANNELS.map((channel) =>
			setNotificationChannelAsync(channel.id, {
				name: channel.name(),
				importance: channel.importance,
				lightColor: LIGHT_COLOR,
				showBadge: false,
				enableVibrate: channel.defaultSound,
				...(channel.defaultSound ? {} : { sound: null }),
			}),
		),
	);
}

export async function getNotificationPermissionStatus(): Promise<NotificationPermissionStatus> {
	if (isTvBuild || Platform.OS === "web") return "denied";
	const permissions = await getPermissionsAsync();
	if (permissions.granted || permissions.ios?.status === IosAuthorizationStatus.PROVISIONAL) return "granted";
	return permissions.canAskAgain ? "undetermined" : "denied";
}

export async function requestNotificationPermission(): Promise<boolean> {
	if (isTvBuild || Platform.OS === "web") return false;
	await ensureNotificationChannels();
	const current = await getNotificationPermissionStatus();
	if (current === "granted") return true;
	if (current === "denied") return false;
	const permissions = await requestPermissionsAsync();
	return permissions.granted || permissions.ios?.status === IosAuthorizationStatus.PROVISIONAL;
}

interface DeviceNotificationInput {
	category: DeviceNotificationCategory;
	title: string;
	body?: string;
	url?: string;
	dedupeKey?: string;
}

export async function presentDeviceNotification(input: DeviceNotificationInput): Promise<boolean> {
	if (isTvBuild || Platform.OS === "web") return false;
	await ensureNotificationSettingsLoaded();
	if (!useDeviceNotificationSettings.getState()[input.category]) return false;
	if ((await getNotificationPermissionStatus()) !== "granted") return false;
	await ensureNotificationChannels();
	const content: NotificationContentInput = {
		title: input.title,
		...(input.body === undefined || input.body.length === 0 ? {} : { body: input.body }),
		...(input.url === undefined ? {} : { data: { url: input.url } }),
		sound: input.category === "updates" || input.category === "security" ? true : undefined,
	};
	const present = async (): Promise<void> => {
		await scheduleNotificationAsync({
			content,
			trigger: Platform.OS === "android" ? { channelId: channelIdFor(input.category) } : null,
		});
	};
	if (input.dedupeKey === undefined) {
		await present();
		return true;
	}
	return deliveredKeys.presentOnce(input.dedupeKey, present);
}

export function notifyUpdateAvailable(version: string): Promise<boolean> {
	return presentDeviceNotification({
		category: "updates",
		title: t().notificationsAppUpdateAvailable(version),
		body: t().notificationsAppUpdateAvailableBody(),
		url: "/updates",
		dedupeKey: `update-available:${version}`,
	});
}

export function notifyUpdateReady(version: string): Promise<boolean> {
	return presentDeviceNotification({
		category: "updates",
		title: t().notificationsAppUpdateReady(version),
		body: t().notificationsAppUpdateReadyBody(),
		url: "/updates",
		dedupeKey: `update-ready:${version}`,
	});
}
