const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const excludedOnTv = require("./plugins/tv-excluded-modules");

/** @type {import("expo/metro-config").MetroConfig} */
const config = getDefaultConfig(__dirname);

// Expo leaves inline requires off; deferring a module's evaluation to its first use is the
// standard React Native startup win (the template enables it by default).
config.transformer.getTransformOptions = () =>
	Promise.resolve({
		transform: { inlineRequires: true },
	});

if (process.env.EXPO_TV === "1") {
	const stub = path.join(__dirname, "plugins", "inert-module-stub.js");
	/** @type {NonNullable<NonNullable<import("expo/metro-config").MetroConfig["resolver"]>["resolveRequest"]>} */
	const resolveRequest = (context, moduleName, platform) => {
		if (excludedOnTv.includes(moduleName)) return { type: "sourceFile", filePath: stub };
		return context.resolveRequest(context, moduleName, platform);
	};
	config.resolver = { ...config.resolver, resolveRequest };
}

module.exports = config;
