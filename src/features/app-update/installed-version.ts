import { nativeApplicationVersion } from "expo-application";
import Constants from "expo-constants";

export function installedAppVersion(): string {
	return nativeApplicationVersion ?? Constants.expoConfig?.version ?? "0.0.0";
}
