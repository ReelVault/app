import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { de } from "@/common/i18n/locales/de";
import { en } from "@/common/i18n/locales/en";
import { es } from "@/common/i18n/locales/es";
import { fr } from "@/common/i18n/locales/fr";
import { it } from "@/common/i18n/locales/it";
import { pl } from "@/common/i18n/locales/pl";
import { pt } from "@/common/i18n/locales/pt";

const catalogs = { de, en, es, fr, it, pl, pt } as const;

function signatureOf(value: unknown): string {
	if (typeof value === "function") return `function/${value.length}`;
	return typeof value;
}

const SELF_PATH = join(import.meta.dir, "locale-parity.test.ts");
const T_CALL_KEY = /\bt\(\)\.(\w+)/g;
// The lookahead keeps a call result (`const message = t().errorGeneric()`) from being
// registered as an alias, so `message.includes(...)` / `label.length` are not catalog keys.
const T_ALIAS_DECLARATION = /const\s+(\w+)\s*=\s*t\(\)(?![\w.])/g;

function sourceFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) return sourceFiles(path);
		return entry.name.endsWith(".ts") || entry.name.endsWith(".tsx") ? [path] : [];
	});
}

function usedKeysInTexts(texts: readonly string[]): Set<string> {
	const aliases = new Set<string>(["messages"]);
	for (const text of texts) {
		for (const match of text.matchAll(T_ALIAS_DECLARATION)) {
			if (match[1] !== undefined) aliases.add(match[1]);
		}
	}
	const aliasKey = new RegExp(`\\b(?:${[...aliases].join("|")})\\.(\\w+)`, "g");
	const used = new Set<string>();
	for (const text of texts) {
		for (const pattern of [T_CALL_KEY, aliasKey]) {
			for (const match of text.matchAll(pattern)) {
				if (match[1] !== undefined) used.add(match[1]);
			}
		}
	}
	return used;
}

function usedMessageKeys(): Set<string> {
	const root = join(import.meta.dir, "..");
	const files = [...sourceFiles(join(root, "src")), ...sourceFiles(join(root, "tests"))].filter((path) => path !== SELF_PATH);
	const texts = files.map((path) => readFileSync(path, "utf8"));
	return usedKeysInTexts(texts);
}

describe("locale catalogs", () => {
	test("every locale has the same keys as pl with the same value kinds and function arities", () => {
		const mismatches: string[] = [];

		for (const [locale, catalog] of Object.entries(catalogs)) {
			if (locale === "pl") continue;
			for (const [key, polishValue] of Object.entries(pl)) {
				if (!Object.hasOwn(catalog, key)) {
					mismatches.push(`${locale}.${key}: missing`);
					continue;
				}
				const value = catalog[key as keyof typeof catalog];
				if (signatureOf(value) !== signatureOf(polishValue)) {
					mismatches.push(`${locale}.${key}: ${signatureOf(value)} != pl ${signatureOf(polishValue)}`);
				}
			}
			for (const key of Object.keys(catalog)) {
				if (!Object.hasOwn(pl, key)) mismatches.push(`${locale}.${key}: not in pl`);
			}
		}

		expect(mismatches).toEqual([]);
	});

	test("every catalog key is called through t() or a t() alias in src or tests", () => {
		const used = usedMessageKeys();

		expect(Object.keys(pl).filter((key) => !used.has(key))).toEqual([]);
	});
});

describe("used-key extraction", () => {
	test("a t().key() call result is not an alias, so its own properties are not catalog keys", () => {
		const used = usedKeysInTexts([
			"const message = t().errorGeneric(); void message.includes(marker);",
			"const label = t().detailsEpisodeLabel(1, title); void label.length;",
		]);

		expect(used.has("errorGeneric")).toBe(true);
		expect(used.has("detailsEpisodeLabel")).toBe(true);
		expect(used.has("includes")).toBe(false);
		expect(used.has("length")).toBe(false);
	});

	test("a bare t() alias still counts its keys", () => {
		const used = usedKeysInTexts(["const strings = t(); void strings.errorGeneric;"]);

		expect(used.has("errorGeneric")).toBe(true);
	});
});
