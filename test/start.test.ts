import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { start } from "../src/commands/start.ts";
import { EntityType } from "../src/target-process/models/tp-bookable-entity.ts";

import { EntityBuilder } from "./_builders/entity.builder.ts";
import { silenceOutput } from "./_fakes/capture-output.ts";
import { createFakeProvider } from "./_fakes/fake-provider.ts";

const DATE = "2026-12-10";
const VERSION = "4.1.0";

describe("start without a terminal", () => {
    silenceOutput();

    let fakes: ReturnType<typeof createFakeProvider>;

    beforeEach(() => {
        fakes = createFakeProvider();
        fakes.harvest.projects = [
            {
                id: 7,
                name: "Acme Portal",
                tasks: [
                    { id: 70, name: "Development" },
                    { id: 71, name: "Meetings" },
                    { id: 72, name: "Dev Management Time" },
                ],
            },
            { id: 8, name: "Acme Mobile", tasks: [{ id: 80, name: "Meetings" }] },
        ];
        fakes.targetprocess.entities = [
            new EntityBuilder().withId(4321).withName("Add login page").withType(EntityType.TASK).build(),
        ];
    });

    it("starts a running timer for the Targetprocess task on the named project", async () => {
        await start(VERSION, fakes.provider, DATE, { tpId: 4321, project: "portal", interactive: false });

        const [entry, ...others] = await fakes.harvest.getTimeEntries(DATE);
        assert.strictEqual(others.length, 0);
        assert.strictEqual(entry?.running, true);
        assert.strictEqual(entry?.hours, 0);
        assert.strictEqual(entry?.metadata?.tpBookableEntity?.Id, 4321);
        assert.deepStrictEqual(
            fakes.harvest.entries.map((stored) => [stored.projectId, stored.taskId]),
            [[7, 70]]
        );
    });

    it("refuses to start without a project, and starts nothing", async () => {
        await assert.rejects(
            () => start(VERSION, fakes.provider, DATE, { tpId: 4321, interactive: false }),
            /--project is required/
        );

        assert.deepStrictEqual(fakes.harvest.entries, []);
    });

    it("names the candidates when the project text fits more than one project", async () => {
        await assert.rejects(
            () => start(VERSION, fakes.provider, DATE, { tpId: 4321, project: "acme", interactive: false }),
            /Acme Portal.*Acme Mobile/
        );
    });

    it("refuses a project that matches nothing", async () => {
        await assert.rejects(
            () => start(VERSION, fakes.provider, DATE, { tpId: 4321, project: "globex", interactive: false }),
            /No Harvest project matches "globex"/
        );
    });

    it("uses the named task instead of the default one", async () => {
        await start(VERSION, fakes.provider, DATE, { tpId: 4321, project: "portal", task: "meet", interactive: false });

        assert.strictEqual(fakes.harvest.entries[0]?.taskId, 71);
    });

    it("lists the tasks when the project has no default task to fall back on", async () => {
        await assert.rejects(
            () => start(VERSION, fakes.provider, DATE, { tpId: 4321, project: "mobile", interactive: false }),
            /--task is required.*Meetings/
        );

        assert.deepStrictEqual(fakes.harvest.entries, []);
    });

    it("starts a timer with no Targetprocess entity against the management task", async () => {
        await start(VERSION, fakes.provider, DATE, { project: "portal", notes: "Sprint planning", interactive: false });

        const [entry] = await fakes.harvest.getTimeEntries(DATE);
        assert.strictEqual(entry?.metadata, null);
        assert.deepStrictEqual(entry?.notes, ["Sprint planning"]);
        assert.strictEqual(fakes.harvest.entries[0]?.taskId, 72);
    });

    it("records time already spent and leaves the timer running", async () => {
        await start(VERSION, fakes.provider, DATE, { tpId: 4321, project: "portal", hours: 1.5, interactive: false });

        const [entry] = await fakes.harvest.getTimeEntries(DATE);
        assert.strictEqual(entry?.hours, 1.5);
        assert.strictEqual(entry?.running, true);
    });

    it("records time already spent without running the timer when asked to leave it stopped", async () => {
        await start(VERSION, fakes.provider, DATE, {
            tpId: 4321,
            project: "portal",
            hours: 1.5,
            stopped: true,
            interactive: false,
        });

        const [entry] = await fakes.harvest.getTimeEntries(DATE);
        assert.strictEqual(entry?.hours, 1.5);
        assert.strictEqual(entry?.running, false);
    });

    it("refuses a stopped timer with no time on it", async () => {
        await assert.rejects(
            () => start(VERSION, fakes.provider, DATE, { tpId: 4321, project: "portal", stopped: true, interactive: false }),
            /--stopped needs --hours/
        );

        assert.deepStrictEqual(fakes.harvest.entries, []);
    });

    it("fails for a Targetprocess id that does not exist, and starts nothing", async () => {
        await assert.rejects(
            () => start(VERSION, fakes.provider, DATE, { tpId: 999, project: "portal", interactive: false }),
            /Targetprocess entity 999 could not be found/
        );

        assert.deepStrictEqual(fakes.harvest.entries, []);
    });

    it("fails for a user story, which cannot take time directly", async () => {
        fakes.targetprocess.entities = [new EntityBuilder().withId(500).withType(EntityType.USERSTORY).build()];

        await assert.rejects(
            () => start(VERSION, fakes.provider, DATE, { tpId: 500, project: "portal", interactive: false }),
            /cannot log time directly to a user story/
        );
    });

    it("fails when Harvest refuses the timer", async () => {
        fakes.harvest.refusesChanges = true;

        await assert.rejects(() => start(VERSION, fakes.provider, DATE, { tpId: 4321, project: "portal", interactive: false }));
    });
});
