import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { ROUTE_MANIFEST } from "../src/common/lib/route-manifest";

const ROOT = join(import.meta.dir, "..");
const SRC = join(ROOT, "src");

const SOURCE_EXTENSIONS = [".ts", ".tsx"] as const;
const ROUTE_EXTENSION = /\.tsx$/;
const MAX_ROUTE_LINES = 20;

type Layer = "common" | "phone" | "tv";

interface SourceFile {
	path: string;
	layer: Layer | undefined;
}

const FORBIDDEN_IMPORTS: Record<Layer, ReadonlySet<Layer>> = {
	common: new Set(["phone", "tv"]),
	phone: new Set(["tv"]),
	tv: new Set(["phone"]),
};

const ROUTE_ROOTS: Record<"phone" | "tv", string> = {
	phone: "src/platforms/phone/app",
	tv: "src/platforms/tv/app",
};

// Route differences between surfaces come from the manifest: a route key
// present on only one surface is the deliberate surface-only marker.
const ALLOWED_ROUTE_DIFFERENCES: ReadonlySet<string> = new Set(
	[...Object.keys(ROUTE_MANIFEST.phone), ...Object.keys(ROUTE_MANIFEST.tv)]
		.filter((key) => !(key in ROUTE_MANIFEST.phone && key in ROUTE_MANIFEST.tv))
		.map((key) => `${key}.tsx`),
);

const IMPORT_PATTERN = /(?:from\s+|import\s*\(?\s*|require\s*\(\s*)["']([^"']+)["']/g;

function walk(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) return walk(path);
		return SOURCE_EXTENSIONS.some((extension) => entry.name.endsWith(extension)) ? [path] : [];
	});
}

function toPosix(path: string): string {
	return path.split("\\").join("/");
}

function layerOf(relativePath: string): Layer | undefined {
	if (relativePath.startsWith("common/")) return "common";
	if (relativePath.startsWith("platforms/phone/")) return "phone";
	if (relativePath.startsWith("platforms/tv/")) return "tv";
	return undefined;
}

function importedLayer(specifier: string, fromPath: string): Layer | undefined {
	if (specifier.startsWith("@/common/")) return "common";
	if (specifier.startsWith("@/platforms/phone/")) return "phone";
	if (specifier.startsWith("@/platforms/tv/")) return "tv";
	if (specifier.startsWith("./") || specifier.startsWith("../") || specifier === "." || specifier === "..") {
		const relativeToSrc = toPosix(relative(SRC, join(dirname(fromPath), specifier)));
		if (relativeToSrc.startsWith("../")) return undefined;
		return layerOf(relativeToSrc);
	}
	return undefined;
}

function importsOf(path: string): string[] {
	const source = readFileSync(path, "utf8");
	return [...source.matchAll(IMPORT_PATTERN)].map((match) => match[1]);
}

function routeFiles(directory: string): Set<string> {
	return new Set(walk(join(ROOT, directory)).map((path) => toPosix(relative(join(ROOT, directory), path))));
}

function checkImportBoundaries(files: SourceFile[]): string[] {
	const violations: string[] = [];
	for (const file of files) {
		if (file.layer === undefined) continue;
		for (const specifier of importsOf(file.path)) {
			const target = importedLayer(specifier, file.path);
			if (target === undefined || target === file.layer) continue;
			if (!FORBIDDEN_IMPORTS[file.layer].has(target)) continue;
			violations.push(`${toPosix(relative(ROOT, file.path))}: ${file.layer} must not import ${target} (${specifier})`);
		}
	}
	return violations;
}

function checkRouteParity(): string[] {
	const phone = routeFiles(ROUTE_ROOTS.phone);
	const tv = routeFiles(ROUTE_ROOTS.tv);
	const missingOnTv = [...phone].filter((route) => !(tv.has(route) || ALLOWED_ROUTE_DIFFERENCES.has(route)));
	const missingOnPhone = [...tv].filter((route) => !(phone.has(route) || ALLOWED_ROUTE_DIFFERENCES.has(route)));
	return [
		...missingOnTv.map((route) => `${ROUTE_ROOTS.tv}: missing route "${route}" present on phone`),
		...missingOnPhone.map((route) => `${ROUTE_ROOTS.phone}: missing route "${route}" present on tv`),
	];
}

function checkManifestCoverage(): string[] {
	const violations: string[] = [];
	for (const surface of ["phone", "tv"] as const) {
		const files = new Set([...routeFiles(ROUTE_ROOTS[surface])].map((route) => route.replace(ROUTE_EXTENSION, "")));
		const manifestKeys = new Set(Object.keys(ROUTE_MANIFEST[surface]));
		for (const route of files) {
			if (!manifestKeys.has(route))
				violations.push(`${ROUTE_ROOTS[surface]}/${route}.tsx: route has no entry in ROUTE_MANIFEST.${surface}`);
		}
		for (const key of manifestKeys) {
			if (!files.has(key)) violations.push(`route-manifest: ${surface} entry "${key}" has no route file`);
		}
	}
	return violations;
}

function checkThinRoutes(): string[] {
	const violations: string[] = [];
	for (const directory of Object.values(ROUTE_ROOTS)) {
		for (const route of routeFiles(directory)) {
			if (route.endsWith("_layout.tsx") || route.endsWith("_layout.ts")) continue;
			const path = join(ROOT, directory, route);
			const lines = readFileSync(path, "utf8").split("\n").length;
			if (lines > MAX_ROUTE_LINES) {
				violations.push(
					`${directory}/${route}: route has ${lines} lines, keep it under ${MAX_ROUTE_LINES} and move the screen to screens/`,
				);
			}
		}
	}
	return violations;
}

const files = walk(SRC).map((path): SourceFile => {
	const relativePath = toPosix(relative(SRC, path));
	return { path, layer: layerOf(relativePath) };
});

const violations = [...checkImportBoundaries(files), ...checkRouteParity(), ...checkManifestCoverage(), ...checkThinRoutes()];

if (violations.length > 0) {
	console.error("Architecture violations:\n");
	for (const violation of violations) console.error(`- ${violation}`);
	process.exitCode = 1;
} else {
	process.stdout.write("Architecture ok: import boundaries, route parity and thin routes.\n");
}
