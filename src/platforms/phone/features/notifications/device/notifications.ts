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
import { ensureNotificationSettingsLoaded, useDeviceNotificationSettings } from "./settings";

export type NotificationPermissionStatus = "granted" | "denied" | "undetermined";

const UPDATE_CHANNEL_ID = "updates";
const LIBRARY_CHANNEL_ID = "library";
const SYSTEM_CHANNEL_ID = "system";
const SECURITY_CHANNEL_ID = "security";
const LIGHT_COLOR = "#50F483";
const DELIVERED_PREFIX = "device-notification.delivered.";
const DELIVERED_KEYS_KEY = "device-notification.delivered-keys";
const DELIVERED_LIMIT = 200;
const deliveredStore = new LocalKvPersistentStore();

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

function parseDeliveredKeys(raw: string | undefined): string[] {
	if (raw === undefined) return [];
	try {
		const parsed: unknown = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter((entry): entry is string => typeof entry === "string").slice(-DELIVERED_LIMIT);
	} catch {
		return [];
	}
}

async function readDeliveredKeys(): Promise<string[]> {
	return parseDeliveredKeys(await deliveredStore.get(DELIVERED_KEYS_KEY));
}

async function writeDeliveredKeys(keys: readonly string[]): Promise<void> {
	await deliveredStore.set(DELIVERED_KEYS_KEY, JSON.stringify(keys.slice(-DELIVERED_LIMIT)));
}

async function isDelivered(key: string): Promise<boolean> {
	const keys = await readDeliveredKeys();
	if (keys.includes(key)) return true;
	// Legacy per-id keys predate the bounded ring; the store cannot enumerate
	// keys, so migrate a legacy entry into the ring the first time it is checked.
	if ((await deliveredStore.get(`${DELIVERED_PREFIX}${key}`)) === undefined) return false;
	await writeDeliveredKeys([...keys, key]);
	await deliveredStore.remove(`${DELIVERED_PREFIX}${key}`);
	return true;
}

async function markDelivered(key: string): Promise<void> {
	const keys = await readDeliveredKeys();
	await writeDeliveredKeys([...keys.filter((entry) => entry !== key), key]);
	await deliveredStore.remove(`${DELIVERED_PREFIX}${key}`);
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
	if (input.dedupeKey !== undefined && (await isDelivered(input.dedupeKey))) return false;
	await ensureNotificationChannels();
	const content: NotificationContentInput = {
		title: input.title,
		...(input.body === undefined || input.body.length === 0 ? {} : { body: input.body }),
		...(input.url === undefined ? {} : { data: { url: input.url } }),
		sound: input.category === "updates" || input.category === "security" ? true : undefined,
	};
	await scheduleNotificationAsync({
		content,
		trigger: Platform.OS === "android" ? { channelId: channelIdFor(input.category) } : null,
	});
	if (input.dedupeKey !== undefined) await markDelivered(input.dedupeKey);
	return true;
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
