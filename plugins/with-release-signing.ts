import { type ConfigPlugin, withAppBuildGradle } from "expo/config-plugins";

const RELEASE_SIGNING_CONFIG = `        release {
            storeFile(file(findProperty('RELEASE_STORE_FILE') ?: 'debug.keystore'))
            storePassword(findProperty('RELEASE_STORE_PASSWORD') ?: 'android')
            keyAlias(findProperty('RELEASE_KEY_ALIAS') ?: 'androiddebugkey')
            keyPassword(findProperty('RELEASE_KEY_PASSWORD') ?: 'android')
        }
`;

const SIGNING_CONFIGS_END = /\n( *)\}\n( *)buildTypes \{/;
const RELEASE_BUILD_TYPE_SIGNING = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;

function applyReleaseSigning(contents: string): string {
	if (contents.includes("signingConfigs.release")) return contents;
	if (!SIGNING_CONFIGS_END.test(contents)) {
		throw new Error("with-release-signing: signingConfigs block not found in app/build.gradle");
	}
	if (!RELEASE_BUILD_TYPE_SIGNING.test(contents)) {
		throw new Error("with-release-signing: release buildType not found in app/build.gradle");
	}
	const withSigningConfig = contents.replace(
		SIGNING_CONFIGS_END,
		(_match, closingIndent: string, buildTypesIndent: string) =>
			`\n${RELEASE_SIGNING_CONFIG}${closingIndent}}\n${buildTypesIndent}buildTypes {`,
	);
	return withSigningConfig.replace(RELEASE_BUILD_TYPE_SIGNING, "$1signingConfig signingConfigs.release");
}

const withReleaseSigning: ConfigPlugin = (config) =>
	withAppBuildGradle(config, (mod) => {
		mod.modResults.contents = applyReleaseSigning(mod.modResults.contents);
		return mod;
	});

export default withReleaseSigning;
