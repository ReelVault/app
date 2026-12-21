import { getLocales } from "expo-localization";

import type { de } from "./locales/de";
import type { en } from "./locales/en";
import type { es } from "./locales/es";
import type { fr } from "./locales/fr";
import type { it } from "./locales/it";
import type { pl } from "./locales/pl";
import type { pt } from "./locales/pt";

export type MessageLocale = "pl" | "en" | "es" | "de" | "fr" | "pt" | "it";

export type AppMessages = typeof pl;

declare function require(id: "./locales/pl"): { pl: typeof pl };
declare function require(id: "./locales/en"): { en: typeof en };
declare function require(id: "./locales/es"): { es: typeof es };
declare function require(id: "./locales/de"): { de: typeof de };
declare function require(id: "./locales/fr"): { fr: typeof fr };
declare function require(id: "./locales/pt"): { pt: typeof pt };
declare function require(id: "./locales/it"): { it: typeof it };

const messageLocales = new Set<string>(["pl", "en", "es", "de", "fr", "pt", "it"]);
const LANGUAGE_SUBTAG_SEPARATOR = /[-_]/;

function isMessageLocale(code: string | null | undefined): code is MessageLocale {
	return code != null && messageLocales.has(code);
}

/** The first supported language in the system preference list, falling back to English. */
export function pickMessageLocale(locales: ReadonlyArray<{ languageCode?: string | null | undefined }>): MessageLocale {
	for (const { languageCode } of locales) {
		const base = languageCode?.split(LANGUAGE_SUBTAG_SEPARATOR, 1)[0];
		if (isMessageLocale(base)) return base;
	}
	return "en";
}

const locale: MessageLocale = pickMessageLocale(getLocales());

/** Locale of the loaded catalog, frozen at startup together with the catalog itself. */
export function currentMessageLocale(): MessageLocale {
	return locale;
}

// require() lazily evaluates only the active catalog; a static import would evaluate every locale at startup.
function loadCatalog(): AppMessages {
	switch (locale) {
		case "pl":
			return require("./locales/pl").pl;
		case "en":
			return require("./locales/en").en;
		case "es":
			return require("./locales/es").es;
		case "de":
			return require("./locales/de").de;
		case "fr":
			return require("./locales/fr").fr;
		case "pt":
			return require("./locales/pt").pt;
		case "it":
			return require("./locales/it").it;
		default:
			return require("./locales/en").en;
	}
}

const catalog = loadCatalog();

export function t(): AppMessages {
	return catalog;
}
