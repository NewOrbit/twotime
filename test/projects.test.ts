import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { projects } from "../src/commands/projects.ts";

import { captureOutput } from "./_fakes/capture-output.ts";
import { createFakeProvider } from "./_fakes/fake-provider.ts";

const acmePortal = {
    id: 7,
    name: "Acme Portal",
    tasks: [
        { id: 70, name: "Development" },
        { id: 71, name: "Meetings" },
    ],
};

describe("projects", () => {
    it("prints the projects and their tasks as JSON and nothing else", async () => {
        const fakes = createFakeProvider();
        fakes.harvest.projects = [acmePortal];

        const { stdout } = await captureOutput(() => projects(fakes.provider, true));

        assert.deepStrictEqual(JSON.parse(stdout), { projects: [acmePortal] });
    });

    it("lists each project with its tasks and the ids --project and --task accept", async () => {
        const fakes = createFakeProvider();
        fakes.harvest.projects = [acmePortal];

        const { stdout } = await captureOutput(() => projects(fakes.provider, false));

        for (const expected of [/Acme Portal.*\b7\b/, /Development.*\b70\b/, /Meetings.*\b71\b/]) {
            assert.match(stdout, expected);
        }
    });
});
