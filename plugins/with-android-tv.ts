import { copyFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

import { type AndroidManifest, type ConfigPlugin, withAndroidManifest, withDangerousMod } from "expo/config-plugins";

type ManifestRoot = AndroidManifest["manifest"];
type Application = NonNullable<ManifestRoot["application"]>[number];
type Activity = NonNullable<Application["activity"]>[number];

export interface AndroidTvOptions {
	landscape: boolean;
	leanbackLauncher: boolean;
}

const TV_FEATURES = ["android.hardware.touchscreen", "android.software.leanback"] as const;
const LAUNCHER_CATEGORY = "android.intent.category.LAUNCHER";
const LEANBACK_CATEGORY = "android.intent.category.LEANBACK_LAUNCHER";
const LANDSCAPE = "landscape";
const BANNER_SOURCE = "assets/images/tv-banner.png";
const BANNER_RESOURCE = "tv_banner";

function addOptionalFeatures(root: ManifestRoot): void {
	const features = root["uses-feature"] ?? [];
	for (const name of TV_FEATURES) {
		if (!features.some((feature) => feature.$["android:name"] === name)) {
			features.push({ $: { "android:name": name, "android:required": "false" } });
		}
	}
	root["uses-feature"] = features;
}

function hasCategory(categories: ReadonlyArray<{ $: { "android:name": string } }>, name: string): boolean {
	return categories.some((category) => category.$["android:name"] === name);
}

function forEachActivity(root: ManifestRoot, visit: (activity: Activity) => void): void {
	for (const application of root.application ?? []) {
		for (const activity of application.activity ?? []) {
			visit(activity);
		}
	}
}

function addLeanbackLauncher(root: ManifestRoot): void {
	forEachActivity(root, (activity) => {
		for (const filter of activity["intent-filter"] ?? []) {
			const categories = filter.category ?? [];
			if (hasCategory(categories, LAUNCHER_CATEGORY) && !hasCategory(categories, LEANBACK_CATEGORY)) {
				filter.category = [...categories, { $: { "android:name": LEANBACK_CATEGORY } }];
			}
		}
	});
}

function isLauncherActivity(activity: Activity): boolean {
	return (activity["intent-filter"] ?? []).some((filter) => hasCategory(filter.category ?? [], LAUNCHER_CATEGORY));
}

function forceLandscapeLauncher(root: ManifestRoot): void {
	forEachActivity(root, (activity) => {
		if (isLauncherActivity(activity)) {
			activity.$["android:screenOrientation"] = LANDSCAPE;
		}
	});
}

// Without a banner the TV launcher falls back to the small square icon plus the app name.
function addBanner(root: ManifestRoot): void {
	for (const application of root.application ?? []) {
		Object.assign(application.$, { "android:banner": `@drawable/${BANNER_RESOURCE}` });
	}
}

export function applyAndroidTv(manifest: AndroidManifest, options: AndroidTvOptions): void {
	addOptionalFeatures(manifest.manifest);
	// Only the TV build joins the TV launcher: a side-installed phone build would otherwise show up
	// there as a second, portrait entry next to the TV one.
	if (options.leanbackLauncher) {
		addLeanbackLauncher(manifest.manifest);
		addBanner(manifest.manifest);
	}
	if (options.landscape) {
		forceLandscapeLauncher(manifest.manifest);
	}
}

const withTvBanner: ConfigPlugin = (config) =>
	withDangerousMod(config, [
		"android",
		async (mod) => {
			if (process.env.EXPO_TV === "1") {
				const directory = join(mod.modRequest.platformProjectRoot, "app/src/main/res/drawable-xhdpi");
				await mkdir(directory, { recursive: true });
				await copyFile(join(mod.modRequest.projectRoot, BANNER_SOURCE), join(directory, `${BANNER_RESOURCE}.png`));
			}
			return mod;
		},
	]);

const withAndroidTv: ConfigPlugin = (config) =>
	withAndroidManifest(withTvBanner(config), (mod) => {
		const isTvBuild = process.env.EXPO_TV === "1";
		applyAndroidTv(mod.modResults, { landscape: isTvBuild, leanbackLauncher: isTvBuild });
		return mod;
	});

export default withAndroidTv;
