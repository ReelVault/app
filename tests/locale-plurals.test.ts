import { describe, expect, test } from "bun:test";

import { de } from "@/common/i18n/locales/de";
import { en } from "@/common/i18n/locales/en";
import { fr } from "@/common/i18n/locales/fr";
import { pl } from "@/common/i18n/locales/pl";

describe("counted messages in Polish (one/few/many)", () => {
	test("search results and item counts agree with the number", () => {
		expect(pl.searchResultsCount(1)).toBe("1 wynik");
		expect(pl.searchResultsCount(2)).toBe("2 wyniki");
		expect(pl.searchResultsCount(5)).toBe("5 wyników");
		expect(pl.collectionItemsCount(1)).toBe("1 tytuł");
		expect(pl.collectionItemsCount(3)).toBe("3 tytuły");
		expect(pl.playlistItemsCount(7)).toBe("7 tytułów");
	});

	test("unread counts and day counts agree with the number", () => {
		expect(pl.notificationsUnreadCount(1)).toBe("1 nieprzeczytana");
		expect(pl.notificationsUnreadCount(2)).toBe("2 nieprzeczytane");
		expect(pl.notificationsUnreadCount(5)).toBe("5 nieprzeczytanych");
		expect(pl.downloadsUnreadCount(1)).toBe("1 nowy");
		expect(pl.downloadsUnreadCount(4)).toBe("4 nowe");
		expect(pl.nextUpMaxAgeDays(1)).toBe("1 dzień");
		expect(pl.nextUpMaxAgeDays(30)).toBe("30 dni");
	});

	test("wrapped summary and series progress agree with their own numbers", () => {
		expect(pl.insightsWrappedSummary(1, 1)).toBe("1 tytuł · 1 dzień oglądania");
		expect(pl.insightsWrappedSummary(2, 5)).toBe("2 tytuły · 5 dni oglądania");
		expect(pl.detailsSeriesProgressValue(1, 1)).toBe("Obejrzano 1 z 1 odcinka");
		expect(pl.detailsSeriesProgressValue(3, 12)).toBe("Obejrzano 3 z 12 odcinków");
	});
});

describe("counted messages in English and German (one/other)", () => {
	test("English nouns agree with the number", () => {
		expect(en.searchResultsCount(1)).toBe("1 result");
		expect(en.searchResultsCount(2)).toBe("2 results");
		expect(en.collectionItemsCount(1)).toBe("1 title");
		expect(en.playlistItemsCount(5)).toBe("5 titles");
		expect(en.nextUpMaxAgeDays(1)).toBe("1 day");
		expect(en.insightsWrappedSummary(1, 1)).toBe("1 title · 1 day watching");
		expect(en.insightsWrappedSummary(2, 9)).toBe("2 titles · 9 days watching");
		expect(en.detailsSeriesProgressValue(1, 1)).toBe("Watched 1 of 1 episode");
		expect(en.detailsSeriesProgressValue(4, 9)).toBe("Watched 4 of 9 episodes");
	});

	test("German nouns agree with the number", () => {
		expect(de.searchResultsCount(1)).toBe("1 Ergebnis");
		expect(de.searchResultsCount(5)).toBe("5 Ergebnisse");
		expect(de.nextUpMaxAgeDays(1)).toBe("1 Tag");
		expect(de.nextUpMaxAgeDays(90)).toBe("90 Tage");
		expect(de.detailsSeriesProgressValue(2, 1)).toBe("2 von 1 Folge gesehen");
		expect(de.insightsWrappedSummary(1, 1)).toBe("1 Titel · 1 Tag geschaut");
	});
});

describe("counted messages in French", () => {
	test("the series progress noun follows the watched count", () => {
		expect(fr.detailsSeriesProgressValue(1, 8)).toBe("1 épisode vu sur 8");
		expect(fr.detailsSeriesProgressValue(3, 8)).toBe("3 épisodes vus sur 8");
		expect(fr.notificationsUnreadCount(1)).toBe("1 non lue");
		expect(fr.notificationsUnreadCount(2)).toBe("2 non lues");
	});
});
