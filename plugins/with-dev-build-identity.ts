import { type ConfigPlugin, withAppBuildGradle } from "expo/config-plugins";

const DEBUG_BUILD_TYPE = /(buildTypes \{\n\s*debug \{\n)/;
const DEV_IDENTITY = '        applicationIdSuffix ".dev"\n        resValue "string", "app_name", "ReelVault Dev"\n';

export const withDevBuildIdentity: ConfigPlugin = (config) =>
	withAppBuildGradle(config, (mod) => {
		if (mod.modResults.language !== "groovy") return mod;
		if (mod.modResults.contents.includes("applicationIdSuffix")) return mod;
		mod.modResults.contents = mod.modResults.contents.replace(DEBUG_BUILD_TYPE, `$1${DEV_IDENTITY}`);
		return mod;
	});

export default withDevBuildIdentity;
