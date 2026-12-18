import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// React Native cannot be loaded under bun test, so screen wiring is pinned at the source.
function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("filtered empty states", () => {
	test("the phone library names an empty genre filter and offers to clear it", () => {
		const source = compactSource("src/platforms/phone/screens/library/[id].tsx");

		expect(source).toContain("emptyTitle={genreId===undefined?t().libraryEmpty():t().browseEmpty()}");
		expect(source).toContain("emptyActionLabel={genreId===undefined?undefined:t().filterClear()}");
		expect(source).toContain("onEmptyAction={genreId===undefined?undefined:()=>pickGenre()}");
	});

	test("the phone collections list names a filter with no matches and offers to clear it", () => {
		const source = compactSource("src/platforms/phone/screens/collections/index.tsx");

		expect(source).toContain("constfiltering=filter.trim().length>0;");
		expect(source).toContain("emptyTitle={filtering?t().collectionsFilterEmpty():t().collectionsEmpty()}");
		expect(source).toContain("emptyActionLabel={filtering?t().filterClear():undefined}");
		expect(source).toContain('onEmptyAction={filtering?()=>setFilter(""):undefined}');
	});
});
