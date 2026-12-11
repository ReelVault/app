import Constants from "expo-constants";

export const isTvBuild: boolean = Constants.expoConfig?.extra?.isTv === true;
