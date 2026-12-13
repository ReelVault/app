import { describe, expect, test } from "bun:test";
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
});
