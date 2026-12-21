import { type ConfigPlugin, withSettingsGradle } from "expo/config-plugins";

import excludedOnTv from "./tv-excluded-modules";

const PREVIOUS_EXCLUDE = /^expoAutolinking\.exclude = .*\n/m;
const USE_EXPO_MODULES = "expoAutolinking.useExpoModules()";

export function applyAutolinkingExclude(contents: string, modules: readonly string[]): string {
	const line = `expoAutolinking.exclude = [${modules.map((name) => `'${name}'`).join(", ")}]`;
	const withoutOld = contents.replace(PREVIOUS_EXCLUDE, "");
	if (!withoutOld.includes(USE_EXPO_MODULES)) throw new Error("with-tv-autolinking-exclude: useExpoModules() not found in settings.gradle");
	return withoutOld.replace(USE_EXPO_MODULES, `${line}\n${USE_EXPO_MODULES}`);
}

const withTvAutolinkingExclude: ConfigPlugin = (config) =>
	withSettingsGradle(config, (mod) => {
		mod.modResults.contents = applyAutolinkingExclude(mod.modResults.contents, excludedOnTv);
		return mod;
	});

export default withTvAutolinkingExclude;
