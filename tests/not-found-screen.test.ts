import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// React Native cannot be loaded under bun test, so the route and screen wiring is pinned at the source.
function compactSource(relativePath: string): string {
	return readFileSync(join(import.meta.dir, "..", relativePath), "utf8").replace(/\s+/g, "");
}

describe("not-found route", () => {
	test("unknown routes render a not-found screen with a way home instead of silently redirecting", () => {
		for (const surface of ["phone", "tv"] as const) {
			const route = compactSource(`src/platforms/${surface}/app/+not-found.tsx`);
			expect(route).not.toContain("Redirect");
			expect(route).toContain(`@/platforms/${surface}/screens/not-found`);

			const screen = compactSource(`src/platforms/${surface}/screens/not-found.tsx`);
			expect(screen).toContain("t().notFoundTitle()");
			expect(screen).toContain("t().notFoundMessage()");
			expect(screen).toContain("t().notFoundAction()");
			expect(screen).toContain('router.replace("/")');
		}
	});
});
