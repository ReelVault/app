import { describe, expect, mock, test } from "bun:test";

await mock.module("expo-localization", () => ({
	getLocales: () => [{ languageCode: "en" }],
}));

const { optionSettingsFor, stepperSettingsFor, switchSettingsFor } = await import("@/common/features/settings/settings-descriptor");
const { bitrateOptionsFor, languageOptionsFor } = await import("@/common/features/settings/settings-options");

const preferences = {
	subtitleSize: "large",
	subtitlePosition: "bottom",
	subtitleColor: "white",
	subtitleBackground: "none",
	audioLanguage: null,
	audioLanguageMode: "pinned",
	subtitleLanguage: "pt",
	hdrMode: "auto",
	maxStreamingBitrateKbps: 3000,
};

describe("option settings descriptors", () => {
	test("sections cover the shared option rows in screen order", () => {
		expect(optionSettingsFor("subtitles").map((row) => row.key)).toEqual([
			"subtitleSize",
			"subtitlePosition",
			"subtitleColor",
			"subtitleBackground",
		]);
		expect(optionSettingsFor("languages").map((row) => row.key)).toEqual(["audioLanguage", "audioLanguageMode", "subtitleLanguage"]);
		expect(optionSettingsFor("video").map((row) => row.key)).toEqual(["hdrMode", "maxStreamingBitrateKbps"]);
	});

	test("language values map the server default to the empty option and back to null", () => {
		const audio = optionSettingsFor("languages").find((row) => row.key === "audioLanguage");
		expect(audio?.value(preferences)).toBe("");
		expect(audio?.options(preferences)).toEqual(languageOptionsFor(""));
		expect(audio?.delta("")).toEqual({ audioLanguage: null });
		expect(audio?.delta("pl")).toEqual({ audioLanguage: "pl" });

		const subtitle = optionSettingsFor("languages").find((row) => row.key === "subtitleLanguage");
		expect(subtitle?.value(preferences)).toBe("pt");
		expect(subtitle?.options(preferences)).toEqual(languageOptionsFor("pt"));
		expect(subtitle?.delta("pt")).toEqual({ subtitleLanguage: "pt" });
	});

	test("max bitrate round-trips between the numeric preference and its string option", () => {
		const bitrate = optionSettingsFor("video").find((row) => row.key === "maxStreamingBitrateKbps");
		expect(bitrate?.value(preferences)).toBe("3000");
		expect(bitrate?.options(preferences)).toEqual(bitrateOptionsFor("3000"));
		expect(bitrate?.delta("4000")).toEqual({ maxStreamingBitrateKbps: 4000 });
		expect(bitrate?.delta("0")).toEqual({ maxStreamingBitrateKbps: 0 });
	});

	test("switch and stepper sections contain exactly the preferences the app applies", () => {
		const switchKeys = (["playback", "subtitles"] as const).flatMap((section) => switchSettingsFor(section).map((row) => row.key));
		expect(switchKeys).toEqual([
			"autoplay",
			"autoSkipIntro",
			"autoSkipCredits",
			"autoSkipRecap",
			"subtitlesEnabled",
			"forcedSubtitlesOnly",
			"autoForcedSubtitles",
			"preferHearingImpaired",
		]);
		expect(stepperSettingsFor("playback").map((row) => row.key)).toEqual(["continueWatchingMinutes", "resumeRewindSeconds"]);
		// The app renders no rating badge on its poster cards (only heroes carry a
		// score, as the website's details hero does), so the profile section has no
		// supported rows: `hideRatingOverlay` must not be offered as a dead control.
		expect(switchSettingsFor("profile")).toEqual([]);
	});

	test("enum option rows pass their value through unchanged", () => {
		const size = optionSettingsFor("subtitles").find((row) => row.key === "subtitleSize");
		expect(size?.value(preferences)).toBe("large");
		expect(size?.delta("small")).toEqual({ subtitleSize: "small" });

		const hdr = optionSettingsFor("video").find((row) => row.key === "hdrMode");
		expect(hdr?.value(preferences)).toBe("auto");
		expect(hdr?.delta("toneMapToSdr")).toEqual({ hdrMode: "toneMapToSdr" });
	});
});
