import { type ConfigPlugin, withAppBuildGradle } from "expo/config-plugins";

const DEBUG_BUILD_TYPE = /(buildTypes \{\n\s*debug \{\n)/;
const DEV_IDENTITY = '        applicationIdSuffix ".dev"\n        resValue "string", "app_name", "ReelVault Dev"\n';

export function applyDevBuildIdentity(contents: string): string {
	if (contents.includes(DEV_IDENTITY)) return contents;
	if (!DEBUG_BUILD_TYPE.test(contents)) {
		throw new Error("with-dev-build-identity: debug buildType not found in app/build.gradle");
	}
	return contents.replace(DEBUG_BUILD_TYPE, `$1${DEV_IDENTITY}`);
}

export const withDevBuildIdentity: ConfigPlugin = (config) =>
	withAppBuildGradle(config, (mod) => {
		if (mod.modResults.language !== "groovy") return mod;
		mod.modResults.contents = applyDevBuildIdentity(mod.modResults.contents);
		return mod;
	});

export default withDevBuildIdentity;
