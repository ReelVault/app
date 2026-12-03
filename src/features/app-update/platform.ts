import { isTvBuild } from "@/lib/build-variant";
import type { AppPlatform } from "./release";

export const APP_PLATFORM: AppPlatform = isTvBuild ? "android-tv" : "android";
