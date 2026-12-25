import type { ExpoConfig } from "expo/config";

import packageJson from "./package.json";
import { buildIosAppTransportSecurity } from "./plugins/with-network-security.ts";
import { allowsInsecureDevHttp } from "./src/common/lib/local-network.ts";

const version = packageJson.version;
const [major = 0, minor = 0, patch = 0] = version.split(".").map(Number);
const isTv = process.env.EXPO_TV === "1";
// Arbitrary cleartext stays an explicit dev-only opt-in, matching the runtime URL policy.
const allowDevArbitraryCleartext = allowsInsecureDevHttp();

const FIGTREE_FONTS = {
	regular: "./node_modules/@expo-google-fonts/figtree/400Regular/Figtree_400Regular.ttf",
	medium: "./node_modules/@expo-google-fonts/figtree/500Medium/Figtree_500Medium.ttf",
	semiBold: "./node_modules/@expo-google-fonts/figtree/600SemiBold/Figtree_600SemiBold.ttf",
	bold: "./node_modules/@expo-google-fonts/figtree/700Bold/Figtree_700Bold.ttf",
};
const BRICOLAGE_FONTS = {
	semiBold: "./node_modules/@expo-google-fonts/bricolage-grotesque/600SemiBold/BricolageGrotesque_600SemiBold.ttf",
	bold: "./node_modules/@expo-google-fonts/bricolage-grotesque/700Bold/BricolageGrotesque_700Bold.ttf",
	extraBold: "./node_modules/@expo-google-fonts/bricolage-grotesque/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf",
};
// The TV surface loaded only this subset at runtime before, so embedding the same set keeps its rendering identical.
const EMBEDDED_FONTS = isTv
	? [FIGTREE_FONTS.regular, FIGTREE_FONTS.medium, BRICOLAGE_FONTS.semiBold, BRICOLAGE_FONTS.bold, BRICOLAGE_FONTS.extraBold]
	: [...Object.values(FIGTREE_FONTS), ...Object.values(BRICOLAGE_FONTS)];

const phonePlugins: NonNullable<ExpoConfig["plugins"]> = isTv
	? []
	: [
			[
				"expo-notifications",
				{
					icon: "./assets/images/notification-icon.png",
					color: "#50F483",
					defaultChannel: "system",
				},
			],
			"expo-background-task",
			[
				"expo-image-picker",
				{
					photosPermission: "ReelVault uses your photo library to set a profile picture.",
				},
			],
			[
				"expo-camera",
				{
					cameraPermission: "ReelVault uses the camera to scan Quick Connect QR codes.",
					recordAudioAndroid: false,
				},
			],
		];

const config: ExpoConfig = {
	name: isTv ? "ReelVault TV" : "ReelVault",
	slug: "reelvault",
	version,
	// The touch build allows rotation in the native config; `useDeviceOrientationPolicy` locks
	// phones to portrait at runtime and leaves tablets free to rotate into landscape.
	orientation: isTv ? "landscape" : "default",
	icon: "./assets/images/icon.png",
	scheme: "reelvault",
	userInterfaceStyle: "automatic",
	ios: {
		bundleIdentifier: "app.reelvault.mobile",
		supportsTablet: true,
		infoPlist: {
			NSAppTransportSecurity: buildIosAppTransportSecurity(allowDevArbitraryCleartext),
			NSLocalNetworkUsageDescription: "ReelVault connects to your media server on the local network.",
		},
	},
	android: {
		package: isTv ? "app.reelvault.tv" : "app.reelvault.mobile",
		versionCode: major * 10000 + minor * 100 + patch,
		adaptiveIcon: {
			backgroundColor: "#060606",
			foregroundImage: "./assets/images/android-icon-foreground.png",
			monochromeImage: "./assets/images/android-icon-monochrome.png",
		},
		predictiveBackGestureEnabled: false,
		// Local app data (MMKV, offline downloads) stays on the device: an Android backup would copy it off unencrypted.
		allowBackup: false,
		permissions: ["android.permission.REQUEST_INSTALL_PACKAGES"],
		blockedPermissions: isTv
			? [
					"android.permission.RECORD_AUDIO",
					"android.permission.CAMERA",
					"android.permission.POST_NOTIFICATIONS",
					"android.permission.RECEIVE_BOOT_COMPLETED",
				]
			: ["android.permission.RECORD_AUDIO"],
	},
	plugins: [
		"expo-router",
		[
			"expo-splash-screen",
			{
				backgroundColor: "#060606",
				image: "./assets/images/splash-icon.png",
				imageWidth: 133,
			},
		],
		"expo-secure-store",
		[
			"expo-font",
			{
				fonts: EMBEDDED_FONTS,
			},
		],
		"./plugins/with-release-signing.ts",
		"./plugins/with-android-tv.ts",
		"./plugins/with-dev-build-identity.ts",
		"./plugins/with-gradle-performance.ts",
		...(isTv ? ["./plugins/with-tv-autolinking-exclude.ts" as const] : []),
		[
			"expo-build-properties",
			{
				android: {
					buildArchs: isTv ? ["arm64-v8a", "armeabi-v7a"] : ["arm64-v8a"],
					enableBundleCompression: false,
					enableMinifyInReleaseBuilds: true,
					enableShrinkResourcesInReleaseBuilds: true,
					gifEnabled: false,
					webpEnabled: false,
					extraProguardRules: [
						"-keep class * extends androidx.room.RoomDatabase { <init>(); }",
						"-keep class androidx.work.impl.WorkDatabase_Impl { <init>(); }",
					].join("\n"),
				},
			},
		],
		"./plugins/with-network-security.ts",
		...phonePlugins,
	],
	experiments: {
		reactCompiler: true,
	},
	extra: {
		isTv,
		router: { root: isTv ? "src/platforms/tv/app" : "src/platforms/phone/app" },
	},
};

export default config;
