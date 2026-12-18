import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// React Native cannot be loaded under bun test, so the QueryState contract is pinned at the source
// alongside the typecheck that rejects an empty state without its title.
function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("QueryState empty contract", () => {
	test("an empty state is typed as a pair with its title and renders whenever empty is set", () => {
		const source = compactSource("src/platforms/phone/ui/query-state.tsx");

		expect(source).toContain("empty:boolean;emptyTitle:string;");
		expect(source).toContain("empty?:undefined;emptyTitle?:undefined;");
		expect(source).toContain("if(props.empty)");
		expect(source).not.toContain("empty&&emptyTitle!==undefined");
	});

	test("consumers omit the empty state instead of passing disabled placeholders", () => {
		for (const path of ["src/platforms/phone/screens/person/[id].tsx", "src/platforms/phone/screens/updates.tsx"]) {
			const source = compactSource(path);
			expect(source).not.toContain("empty={false}");
			expect(source).not.toContain('emptyTitle=""');
		}
	});
});
