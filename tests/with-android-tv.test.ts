import { describe, expect, test } from "bun:test";

import type { AndroidManifest } from "expo/config-plugins";

import { applyAndroidTv } from "../plugins/with-android-tv";

const PHONE = { landscape: false, leanbackLauncher: false } as const;
const TV = { landscape: true, leanbackLauncher: true } as const;

function createManifest(root: Partial<AndroidManifest["manifest"]> = {}): AndroidManifest {
	return { manifest: { $: { "xmlns:android": "http://schemas.android.com/apk/res/android" }, queries: [], ...root } };
}

function launcherManifest(): AndroidManifest {
	return createManifest({
		application: [
			{
				$: { "android:name": ".MainApplication" },
				activity: [
					{
						$: { "android:name": ".MainActivity", "android:screenOrientation": "portrait" },
						"intent-filter": [
							{
								action: [{ $: { "android:name": "android.intent.action.MAIN" } }],
								category: [{ $: { "android:name": "android.intent.category.LAUNCHER" } }],
							},
							{ category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }] },
						],
					},
					{
						$: { "android:name": ".DeepLinkActivity", "android:screenOrientation": "portrait" },
						"intent-filter": [{ category: [{ $: { "android:name": "android.intent.category.DEFAULT" } }] }],
					},
				],
			},
		],
	});
}

function featureNames(manifest: AndroidManifest): string[] {
	return (manifest.manifest["uses-feature"] ?? []).map((feature) => feature.$["android:name"]);
}

function activities(manifest: AndroidManifest) {
	return manifest.manifest.application?.[0]?.activity ?? [];
}

describe("applyAndroidTv", () => {
	test("adds optional TV features once", () => {
		const manifest = createManifest({
			"uses-feature": [{ $: { "android:name": "android.hardware.camera", "android:required": "false" } }],
		});
		applyAndroidTv(manifest, PHONE);
		expect(featureNames(manifest)).toEqual(["android.hardware.camera", "android.hardware.touchscreen", "android.software.leanback"]);
		applyAndroidTv(manifest, PHONE);
		expect(featureNames(manifest)).toHaveLength(3);
	});

	test("adds LEANBACK_LAUNCHER to launcher intent filters only on TV builds", () => {
		const tvManifest = launcherManifest();
		applyAndroidTv(tvManifest, TV);
		const tvFilters = activities(tvManifest)[0]?.["intent-filter"] ?? [];
		expect((tvFilters[0]?.category ?? []).map((category) => category.$["android:name"])).toEqual([
			"android.intent.category.LAUNCHER",
			"android.intent.category.LEANBACK_LAUNCHER",
		]);
		expect((tvFilters[1]?.category ?? []).map((category) => category.$["android:name"])).toEqual(["android.intent.category.DEFAULT"]);

		const phoneManifest = launcherManifest();
		applyAndroidTv(phoneManifest, PHONE);
		const phoneFilters = activities(phoneManifest)[0]?.["intent-filter"] ?? [];
		expect((phoneFilters[0]?.category ?? []).map((category) => category.$["android:name"])).toEqual(["android.intent.category.LAUNCHER"]);
	});

	test("keeps portrait on phone builds", () => {
		const manifest = launcherManifest();
		applyAndroidTv(manifest, PHONE);
		expect(activities(manifest).map((activity) => activity.$["android:screenOrientation"])).toEqual(["portrait", "portrait"]);
	});

	test("forces landscape on the launcher activity for TV builds only", () => {
		const manifest = launcherManifest();
		applyAndroidTv(manifest, TV);
		expect(activities(manifest).map((activity) => activity.$["android:screenOrientation"])).toEqual(["landscape", "portrait"]);
	});

	test("declares the launcher banner on TV builds only", () => {
		const tvManifest = launcherManifest();
		applyAndroidTv(tvManifest, TV);
		expect(tvManifest.manifest.application?.[0]?.$).toMatchObject({ "android:banner": "@drawable/tv_banner" });

		const phoneManifest = launcherManifest();
		applyAndroidTv(phoneManifest, PHONE);
		expect(phoneManifest.manifest.application?.[0]?.$).not.toHaveProperty("android:banner");
	});
});
