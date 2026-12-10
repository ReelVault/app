import { type ConfigPlugin, withAppBuildGradle } from "expo/config-plugins";

const RELEASE_SIGNING_CONFIG = `        release {
            def releaseStoreFile = findProperty('RELEASE_STORE_FILE')
            def releaseStorePassword = findProperty('RELEASE_STORE_PASSWORD')
            def releaseKeyAlias = findProperty('RELEASE_KEY_ALIAS')
            def releaseKeyPassword = findProperty('RELEASE_KEY_PASSWORD')
            def missingReleaseSigning = []
            if (!releaseStoreFile) missingReleaseSigning.add('RELEASE_STORE_FILE')
            if (!releaseStorePassword) missingReleaseSigning.add('RELEASE_STORE_PASSWORD')
            if (!releaseKeyAlias) missingReleaseSigning.add('RELEASE_KEY_ALIAS')
            if (!releaseKeyPassword) missingReleaseSigning.add('RELEASE_KEY_PASSWORD')
            if (!missingReleaseSigning.isEmpty()) {
                if (gradle.startParameter.taskNames.any { it.toLowerCase().contains('release') }) {
                    throw new GradleException('ReelVault release signing is not configured. Missing Gradle properties: ' + missingReleaseSigning.join(', ') + '. Set ORG_GRADLE_PROJECT_RELEASE_STORE_FILE, ORG_GRADLE_PROJECT_RELEASE_STORE_PASSWORD, ORG_GRADLE_PROJECT_RELEASE_KEY_ALIAS and ORG_GRADLE_PROJECT_RELEASE_KEY_PASSWORD (see scripts/create-release-keystore.sh), or build the debug variant instead.')
                }
            } else {
                storeFile(file(releaseStoreFile.toString()))
                storePassword(releaseStorePassword.toString())
                keyAlias(releaseKeyAlias.toString())
                keyPassword(releaseKeyPassword.toString())
            }
        }
`;

const SIGNING_CONFIGS_END = /\n( *)\}\n( *)buildTypes \{/;
const RELEASE_BUILD_TYPE_SIGNING = /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/;

export function applyReleaseSigning(contents: string): string {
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
