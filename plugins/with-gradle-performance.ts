import { type ConfigPlugin, withGradleProperties } from "expo/config-plugins";

const GRADLE_PROPERTIES = {
	"org.gradle.caching": "true",
	"org.gradle.jvmargs": "-Xmx4g -XX:MaxMetaspaceSize=1g -Dfile.encoding=UTF-8",
} as const;

export const withGradlePerformance: ConfigPlugin = (config) =>
	withGradleProperties(config, (mod) => {
		for (const [key, value] of Object.entries(GRADLE_PROPERTIES)) {
			const property = { type: "property" as const, key, value };
			const index = mod.modResults.findIndex((item) => item.type === "property" && item.key === key);
			if (index === -1) {
				mod.modResults.push(property);
			} else {
				mod.modResults[index] = property;
			}
		}
		return mod;
	});

export default withGradlePerformance;
