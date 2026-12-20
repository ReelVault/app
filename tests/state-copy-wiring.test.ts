import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// React Native cannot be loaded under bun test, so screen wiring is pinned at the source.
function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("profile and device empty states", () => {
	test("phone profiles shows an empty state when the account has no profiles", () => {
		const source = compactSource("src/platforms/phone/screens/auth/profiles.tsx");
		expect(source).toContain("empty={!(profilesQuery.isLoading||profilesQuery.isError)&&profiles.length===0}");
		expect(source).toContain("emptyTitle={t().profilesEmpty()}");
	});

	test("TV profiles shows an empty state when the account has no profiles", () => {
		const source = compactSource("src/platforms/tv/screens/auth/profiles.tsx");
		expect(source).toContain("elseif(!(profilesQuery.isLoading||profilesQuery.isError))");
		expect(source).toContain('<TvTextvariant="body">{t().profilesEmpty()}</TvText>');
	});

	test("both security screens announce an empty signed-in devices list", () => {
		expect(compactSource("src/platforms/phone/screens/security.tsx")).toContain(
			'sessions.data.length===0?<AppTextvariant="body">{t().securitySessionsEmpty()}</AppText>:sessionRows',
		);
		const tv = compactSource("src/platforms/tv/screens/security.tsx");
		expect(tv).toContain("}elseif(sessions?.data.length===0)");
		expect(tv).toContain('sessionsEmpty=<TvTextvariant="body">{t().securitySessionsEmpty()}</TvText>');
	});
});

describe("details collection row loading state", () => {
	test("the phone collection rail renders a skeleton while its items load", () => {
		const source = compactSource("src/platforms/phone/ui/details/details-rails.tsx");
		expect(source).toContain('import{SkeletonRail}from"@/platforms/phone/ui/skeleton";');
		expect(source).toContain("if(items.isLoading)return<SkeletonRail/>;");
	});
});

describe("subtitle picker no-subtitles row", () => {
	test("phone and TV panel options honor the disabled informational row", () => {
		const optionSheet = compactSource("src/platforms/phone/ui/option-sheet.tsx");
		expect(optionSheet).toContain("disabled={option.disabled}");
		expect(optionSheet).toContain("disabled:option.disabled===true");
		const panel = compactSource("src/platforms/tv/screens/player/tv-player-panel.tsx");
		expect(panel).toContain("disabled={item.disabled}");
		expect(panel).toContain("accessibilityState={pickerRowAccessibilityState(selected,disabled)}");
		expect(panel).toContain('if(!disabled&&event.nativeEvent.actionName==="activate")onSelect()');
	});

	test("the TV controller excludes disabled rows from D-pad focus and ignores their activation", () => {
		const controller = compactSource("src/platforms/tv/screens/player/use-tv-player-controller.ts");
		expect(controller).toContain("pickerFocusableIds(pickerOptions)");
		expect(controller).toContain("pickerDefaultFocus(pickerOptions)");
		expect(controller).toContain("if(option!==undefined&&!option.disabled)option.onSelect()");
	});
});

const BACKTICK = String.fromCharCode(96);

function templateResetKey(parts: readonly string[]): string {
	return ["retryResetKey={", BACKTICK, ...parts, BACKTICK, "}"].join("");
}

describe("phone query reset keys", () => {
	test("changing phone queries pass their identity key to QueryState", () => {
		expect(compactSource("src/platforms/phone/screens/collections/index.tsx")).toContain(
			"constdebouncedFilter=useDebouncedValue(filter,SEARCH_DEBOUNCE_MS);",
		);
		expect(compactSource("src/platforms/phone/screens/collections/index.tsx")).toContain("retryResetKey={debouncedFilter.trim()}");
		expect(compactSource("src/platforms/phone/screens/genres/[id].tsx")).toContain(templateResetKey(["$", "{genreId}|", "$", "{sort}"]));
		expect(compactSource("src/platforms/phone/screens/library/[id].tsx")).toContain(
			templateResetKey(["$", "{libraryId}|", "$", "{sort}|", "$", '{genreId??""}']),
		);
		expect(compactSource("src/platforms/phone/screens/(main)/search.tsx")).toContain("retryResetKey={debounced.trim()}");
		expect(compactSource("src/platforms/phone/screens/browse.tsx")).toContain(
			templateResetKey(["$", "{typeValue}|", "$", "{genreValue}|", "$", "{decadeValue}"]),
		);
		expect(compactSource("src/platforms/phone/screens/collections/[id].tsx")).toContain(
			templateResetKey(["$", "{collectionId}|", "$", '{sortMode??""}']),
		);
		expect(compactSource("src/platforms/phone/screens/companies/[id].tsx")).toContain("retryResetKey={companyId}");
		expect(compactSource("src/platforms/phone/screens/details/[id].tsx")).toContain("retryResetKey={metadataId}");
		expect(compactSource("src/platforms/phone/screens/insights.tsx")).toContain("retryResetKey={range}");
		expect(compactSource("src/platforms/phone/screens/notifications.tsx")).toContain("retryResetKey={String(unreadOnly)}");
		expect(compactSource("src/platforms/phone/screens/person/[id].tsx")).toContain("retryResetKey={personId}");
		expect(compactSource("src/platforms/phone/screens/playlists/[id].tsx")).toContain("retryResetKey={playlistId}");
	});
});

describe("TV search empty state wiring", () => {
	test("passes collection matches and collection loading into the shared empty message", () => {
		const source = compactSource("src/platforms/tv/screens/(main)/search.tsx");
		expect(source).toContain("searchEmptyMessage({");
		expect(source).toContain("loading:search.isLoading||(hasQuery&&collectionSearch.isLoading)");
		expect(source).toContain("hasCollectionMatches:collectionItems.length>0");
	});
});

describe("cleartext connection warnings", () => {
	test("connect, login and saved-server rows warn for local HTTP while public HTTP keeps the blocked notice", () => {
		const hook = compactSource("src/common/features/session/use-login-screen.ts");
		expect(hook).toContain("activeServerCleartext:activeServerUrl!==undefined&&serverAddressUsesCleartext(activeServerUrl)");
		for (const path of ["src/platforms/phone/screens/auth/login.tsx", "src/platforms/tv/screens/auth/login.tsx"]) {
			const source = compactSource(path);
			expect(source).toContain("activeServerCleartext");
			expect(source).toContain("t().connectInsecureWarning()");
			expect(source).toContain("t().serversInsecureWarning()");
		}
		for (const path of ["src/platforms/phone/screens/servers.tsx", "src/platforms/tv/screens/servers.tsx"]) {
			const source = compactSource(path);
			expect(source).toContain("serverAddressUsesCleartext(server.serverUrl)");
			expect(source).toContain("t().connectInsecureWarning()");
			expect(source).toContain("t().serversInsecureWarning()");
		}
	});
});

describe("phone dialog, stepper, TV search and home loading primitives", () => {
	test("the centered dialog lifts above the keyboard", () => {
		const source = compactSource("src/platforms/phone/ui/dialog.tsx");
		expect(source).toContain("KeyboardAvoidingView");
		expect(source).toContain('behavior="padding"');
		expect(source).toContain('<KeyboardAvoidingViewbehavior="padding"style={styles.flex}>');
	});

	test("stepper buttons meet the touch target and keep their glyphs unscaled", () => {
		const source = compactSource("src/platforms/phone/ui/settings-controls.tsx");
		expect(source).toContain("stepperButton:{width:layout.touchTarget,height:layout.touchTarget,");
		expect(source.match(/allowFontScaling={false}/g)).toHaveLength(2);
	});

	test("the TV search field cannot grow past its fixed height when the system font scales", () => {
		const source = compactSource("src/platforms/tv/screens/(main)/search.tsx");
		expect(source).toContain("height:tvSize(44),");
		expect(source).toContain("allowFontScaling={false}");
	});

	test("the phone tab label follows system font scaling while TV text keeps fixed sizing", () => {
		expect(compactSource("src/platforms/phone/ui/main-tab-bar.tsx")).not.toContain("allowFontScaling={false}");
		expect(compactSource("src/platforms/tv/ui/tv-text.tsx")).toContain("allowFontScaling={false}");
	});

	test("TV home shows a loading skeleton instead of blank space while the identity is not ready", () => {
		const source = compactSource("src/platforms/tv/screens/(main)/home.tsx");
		expect(source).toContain('if(identity!=="ready"||expiry!=="valid")return<TvHomeSkeletonheroHeight={heroHeight}/>;');
		expect(source).not.toContain('if(identity!=="ready"||expiry!=="valid")returnnull;');
	});
});
