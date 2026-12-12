import { getLocales } from "expo-localization";
import type { pl } from "./locales/pl";

type MessageLocale = "pl" | "en" | "es" | "de" | "fr" | "pt" | "it";

export type AppMessages = typeof pl;

declare function require(id: "./locales/pl"): { pl: AppMessages };
declare function require(id: "./locales/en"): { en: AppMessages };
declare function require(id: "./locales/es"): { es: AppMessages };
declare function require(id: "./locales/de"): { de: AppMessages };
declare function require(id: "./locales/fr"): { fr: AppMessages };
declare function require(id: "./locales/pt"): { pt: AppMessages };
declare function require(id: "./locales/it"): { it: AppMessages };

const messageLocales = new Set<string>(["pl", "en", "es", "de", "fr", "pt", "it"]);

function isMessageLocale(code: string | null | undefined): code is MessageLocale {
	return code != null && messageLocales.has(code);
}

const languageCode = getLocales().at(0)?.languageCode;
const locale: MessageLocale = isMessageLocale(languageCode) ? languageCode : "en";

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
