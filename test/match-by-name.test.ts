import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { matchByName } from "../src/utils/match-by-name.ts";

const development = { id: 10, name: "Development" };
const developmentSupport = { id: 11, name: "Development Support" };
const meetings = { id: 12, name: "Meetings" };
const tasks = [developmentSupport, development, meetings];

describe("matchByName", () => {
    it("finds a name whatever its case", () => {
        assert.deepStrictEqual(matchByName(tasks, "meetings"), { kind: "found", item: meetings });
    });

    it("finds the only name containing the text", () => {
        assert.deepStrictEqual(matchByName(tasks, "support"), { kind: "found", item: developmentSupport });
    });

    it("prefers a complete name over longer names that contain it", () => {
        assert.deepStrictEqual(matchByName(tasks, "Development"), { kind: "found", item: development });
    });

    it("reports every candidate when the text fits more than one name", () => {
        assert.deepStrictEqual(matchByName(tasks, "dev"), { kind: "ambiguous", candidates: [developmentSupport, development] });
    });

    it("finds an item by its id", () => {
        assert.deepStrictEqual(matchByName(tasks, "12"), { kind: "found", item: meetings });
    });

    it("reports no match for text that fits nothing", () => {
        assert.deepStrictEqual(matchByName(tasks, "holiday"), { kind: "none" });
    });

    it("does not treat blank text as matching everything", () => {
        assert.deepStrictEqual(matchByName(tasks, "  "), { kind: "none" });
    });
});
