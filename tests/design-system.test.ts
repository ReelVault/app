import { describe, expect, mock, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// `settings-descriptor` reaches expo-localization (and react-native) through the i18n catalog.
await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
}));

await mock.module("react-native", () => ({
	Dimensions: { get: () => ({ height: 540, width: 960 }) },
}));

const { stepperSettingsFor, switchSettingsFor } = await import("@/common/features/settings/settings-descriptor");
const { spacing, typography } = await import("@/platforms/phone/ui/tokens");
const { tvColors, tvFont, tvMetrics } = await import("@/platforms/tv/ui/tokens");

const ROOT = join(import.meta.dir, "..");
const SRC = join(ROOT, "src");

function sourceFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) return sourceFiles(path);
		return entry.name.endsWith(".ts") || entry.name.endsWith(".tsx") ? [path] : [];
	});
}

const TV_TOKEN_NAME = /\b(tvColors|tvMetrics|tvFont|tvBleed)\b/;

function importSpecifiers(path: string): string[] {
	const source = readFileSync(path, "utf8");
	return [...source.matchAll(/(?:from\s+|import\s*\(?\s*)["']([^"']+)["']/g)].map((match) => match[1]);
}

function descriptorSectionsUsedBy(screenPath: string): string[] {
	const source = readFileSync(screenPath, "utf8");
	return [...source.matchAll(/(?:switchSettingsFor|stepperSettingsFor|optionSettingsFor|descriptorOptionRows)\("([a-z]+)"/g)]
		.map((match) => match[1])
		.toSorted();
}

describe("per-surface design tokens", () => {
	test("the duplicate common TV token set is deleted", () => {
		expect(existsSync(join(SRC, "common/design/tv/tokens.ts"))).toBe(false);
		expect(existsSync(join(SRC, "platforms/tv/ui/tokens.ts"))).toBe(true);
		expect(existsSync(join(SRC, "platforms/tv/ui/tv-theme.ts"))).toBe(false);
		expect(existsSync(join(SRC, "platforms/phone/ui/tokens.ts"))).toBe(true);
	});

	test("TV keeps the values its kit renders today", () => {
		expect(tvFont.body).toBe(15);
		expect(tvFont.hero).toBe(40);
		expect(tvFont.label).toBe(14);
		expect(tvMetrics.railWidth).toBe(64);
		expect(tvColors.background).toBe("#060606");
	});

	test("phone keeps its token values", () => {
		expect(typography.body).toBe(16);
		expect(spacing.md).toBe(12);
	});
});

describe("design import boundaries", () => {
	test("no TV file imports the deleted common TV tokens or the phone primitives", () => {
		const violations: string[] = [];
		for (const file of sourceFiles(join(SRC, "platforms/tv"))) {
			for (const specifier of importSpecifiers(file)) {
				if (specifier.includes("common/design/tv")) violations.push(`${file}: ${specifier}`);
				if (specifier.includes("platforms/phone")) violations.push(`${file}: ${specifier}`);
				if (specifier.includes("common/ui/app-text") || specifier.includes("common/ui/row") || specifier.includes("common/ui/stack")) {
					violations.push(`${file}: ${specifier}`);
				}
			}
		}
		expect(violations).toEqual([]);
	});

	test("TV design tokens are imported only from the TV token module", () => {
		const violations: string[] = [];
		for (const file of sourceFiles(join(SRC, "platforms/tv"))) {
			const source = readFileSync(file, "utf8");
			for (const match of source.matchAll(/import\s*\{([^}]*)\}\s*from\s+["']([^"']+)["']/g)) {
				const names = match[1];
				const specifier = match[2];
				if (!TV_TOKEN_NAME.test(names)) continue;
				const fromTokens = specifier.endsWith("platforms/tv/ui/tokens") || specifier === "./tokens" || specifier === "../ui/tokens";
				if (!fromTokens) violations.push(`${file}: ${specifier}`);
			}
		}
		expect(violations).toEqual([]);
	});

	test("no common file imports a platform token module", () => {
		const violations: string[] = [];
		for (const file of sourceFiles(join(SRC, "common"))) {
			for (const specifier of importSpecifiers(file)) {
				if (specifier.includes("platforms/phone") || specifier.includes("platforms/tv")) violations.push(`${file}: ${specifier}`);
			}
		}
		expect(violations).toEqual([]);
	});
});

describe("settings descriptor parity", () => {
	test("descriptor keys are unique and cover both platforms' shared rows", () => {
		const sections = ["playback", "subtitles", "profile"] as const;
		const rowKeys = [
			...sections.flatMap((section) => switchSettingsFor(section).map((row) => row.key)),
			...sections.flatMap((section) => stepperSettingsFor(section).map((row) => row.key)),
		];
		expect(new Set(rowKeys).size).toBe(rowKeys.length);
		expect(switchSettingsFor("playback").map((row) => row.key)).toEqual(["autoplay", "autoSkipIntro", "autoSkipCredits", "autoSkipRecap"]);
		expect(switchSettingsFor("subtitles").map((row) => row.key)).toEqual([
			"subtitlesEnabled",
			"forcedSubtitlesOnly",
			"autoForcedSubtitles",
			"preferHearingImpaired",
		]);
	});

	test("phone and TV settings screens consume the same descriptor sections", () => {
		const phone = descriptorSectionsUsedBy(join(SRC, "platforms/phone/screens/settings.tsx"));
		const tv = descriptorSectionsUsedBy(join(SRC, "platforms/tv/screens/settings.tsx"));
		expect(phone).toEqual(tv);
		expect(phone.length).toBeGreaterThan(0);
	});
});
