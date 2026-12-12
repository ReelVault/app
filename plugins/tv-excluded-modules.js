// Expo modules that only the phone build uses. The TV build leaves them out of both the native autolinking
// (APK size, startup module registration) and the JS bundle (Metro resolves them to an inert stub).
module.exports = [
	"expo-camera",
	"expo-image-picker",
	"expo-notifications",
	"expo-background-task",
	"expo-task-manager",
	"expo-screen-orientation",
	"expo-blur",
	"expo-system-ui",
];
