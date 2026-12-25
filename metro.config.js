const path = require("node:path");
const { getDefaultConfig } = require("expo/metro-config");
const { readdirSync } = require("node:fs");
const excludedOnTv = require("./plugins/tv-excluded-modules");

/** @type {import("expo/metro-config").MetroConfig} */
const config = getDefaultConfig(__dirname);

/**
 * React Native Gesture Handler injects `globalThis._RNGH_MODULE_ID` from its native TurboModule
 * bindings, and GestureHandlerRootView passes that id to Android on first render. With inline
 * requires the package's transitive imports are deferred, so the native module was never loaded
 * before the root view mounted and Android threw "Tried to access a non-existent registry".
 * Keep this package eager while the rest of the graph stays deferred.
 */
/**
 * @param {string} directory
 * @param {Record<string, true>} blockList
 * @returns {Record<string, true>}
 */
function collectModulePaths(directory, blockList) {
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const fullPath = path.join(directory, entry.name);
		if (entry.isDirectory()) collectModulePaths(fullPath, blockList);
		else if (/\.(?:js|jsx|ts|tsx|mjs|cjs)$/.test(entry.name)) blockList[fullPath] = true;
	}
	return blockList;
}

const gestureHandlerRoot = path.join(__dirname, "node_modules", "react-native-gesture-handler");
/** @type {Record<string, true>} */
const inlineRequiresBlockList = {};
collectModulePaths(path.join(gestureHandlerRoot, "src"), inlineRequiresBlockList);
collectModulePaths(path.join(gestureHandlerRoot, "lib", "module"), inlineRequiresBlockList);

// Expo leaves inline requires off; deferring a module's evaluation to its first use is the
// standard React Native startup win (the template enables it by default).
config.transformer.getTransformOptions = () =>
	Promise.resolve({
		transform: { inlineRequires: { blockList: inlineRequiresBlockList } },
	});

// TypeBox ships ESM and CJS builds. Metro picks the ESM one for `import` statements, but its
// ESM `type/object` module declares `var Object` (a TypeScript CJS workaround), so Metro's
// ESM-to-CJS prologue calls `Object.defineProperty` before that `var` is initialised and the
// app crashes at startup. Pin every TypeBox entry to its CJS build (same package version).
/**
 * @param {string} moduleName
 * @returns {string | null}
 */
function resolveTypebox(moduleName) {
	if (moduleName !== "@sinclair/typebox" && !moduleName.startsWith("@sinclair/typebox/")) return null;
	try {
		return require.resolve(moduleName, { paths: [__dirname] });
	} catch {
		return null;
	}
}

const tvStub = process.env.EXPO_TV === "1" ? path.join(__dirname, "plugins", "inert-module-stub.js") : null;

/** @type {NonNullable<NonNullable<import("expo/metro-config").MetroConfig["resolver"]>["resolveRequest"]>} */
const resolveRequest = (context, moduleName, platform) => {
	const typebox = resolveTypebox(moduleName);
	if (typebox !== null) return { type: "sourceFile", filePath: typebox };
	if (tvStub !== null && excludedOnTv.includes(moduleName)) return { type: "sourceFile", filePath: tvStub };
	return context.resolveRequest(context, moduleName, platform);
};

config.resolver = { ...config.resolver, resolveRequest };

module.exports = config;
