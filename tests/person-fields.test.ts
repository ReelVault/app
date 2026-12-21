import { describe, expect, test } from "bun:test";

import { personFields } from "@/common/api/queries/fields";

describe("personFields", () => {
	test("projects exactly the person header fields both surfaces read", () => {
		expect(personFields.split(",").toSorted()).toEqual(["biography", "birthday", "imageId", "knownCredits", "name"]);
	});
});
