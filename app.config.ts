import type { ExpoConfig } from "expo/config";
import packageJson from "./package.json";

const version = packageJson.version;
const [major = 0, minor = 0, patch = 0] = version.split(".").map(Number);
const isTv = process.env.EXPO_TV === "1";

const config: ExpoConfig = {
	name: isTv ? "ReelVault TV" : "ReelVault",
	slug: "reelvault",
	version,
	orientation: isTv ? "landscape" : "portrait",
	icon: "./assets/images/icon.png",
	scheme: "reelvault",
	userInterfaceStyle: "automatic",
	ios: {
		bundleIdentifier: "app.reelvault.mobile",
		supportsTablet: true,
		infoPlist: {
			NSAppTransportSecurity: {
				NSAllowsArbitraryLoads: true,
				NSAllowsLocalNetworking: true,
			},
			NSLocalNetworkUsageDescription: "ReelVault connects to your media server on the local network.",
		},
	},
	android: {
		package: isTv ? "app.reelvault.tv" : "app.reelvault.mobile",
		versionCode: major * 10000 + minor * 100 + patch,
		adaptiveIcon: {
			backgroundColor: "#FFFFFF",
			foregroundImage: "./assets/images/android-icon-foreground.png",
			monochromeImage: "./assets/images/android-icon-monochrome.png",
		},
		predictiveBackGestureEnabled: false,
		blockedPermissions: isTv ? ["android.permission.RECORD_AUDIO", "android.permission.CAMERA"] : ["android.permission.RECORD_AUDIO"],
	},
	plugins: [
		"expo-router",
		[
			"expo-splash-screen",
			{
				backgroundColor: "#0C0C0C",
				image: "./assets/images/splash-icon.png",
				imageWidth: 240,
			},
		],
		"expo-secure-store",
		"./plugins/with-release-signing.ts",
		"./plugins/with-android-tv.ts",
		"./plugins/with-dev-build-identity.ts",
		[
			"expo-build-properties",
			{
				android: {
					usesCleartextTraffic: true,
					buildArchs: isTv ? ["arm64-v8a", "armeabi-v7a"] : ["arm64-v8a"],
					enableBundleCompression: true,
					enableMinifyInReleaseBuilds: true,
					enableShrinkResourcesInReleaseBuilds: true,
				},
			},
		],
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
	],
	experiments: {
		reactCompiler: true,
	},
	extra: {
		isTv,
		router: { root: isTv ? "src/tv/app" : "src/app" },
	},
};

export default config;
