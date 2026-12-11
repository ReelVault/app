import { getLocales } from "expo-localization";
import { de } from "./locales/de";
import { en } from "./locales/en";
import { es } from "./locales/es";
import { fr } from "./locales/fr";
import { it } from "./locales/it";
import { pl } from "./locales/pl";
import { pt } from "./locales/pt";

type MessageLocale = "pl" | "en" | "es" | "de" | "fr" | "pt" | "it";

export type AppMessages = typeof pl;

const catalogs: Record<MessageLocale, AppMessages> = { pl, en, es, de, fr, pt, it };

function isMessageLocale(code: string | null | undefined): code is MessageLocale {
	return code != null && Object.hasOwn(catalogs, code);
}

const languageCode = getLocales().at(0)?.languageCode;
const locale: MessageLocale = isMessageLocale(languageCode) ? languageCode : "en";

export function t(): AppMessages {
	return catalogs[locale];
}
