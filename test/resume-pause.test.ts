import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { pause } from "../src/commands/pause.ts";
import { resume } from "../src/commands/resume.ts";
import { EntityType } from "../src/target-process/models/tp-bookable-entity.ts";
import { getTodaysDate } from "../src/utils/dates.ts";

import { EntityBuilder } from "./_builders/entity.builder.ts";
import { silenceOutput } from "./_fakes/capture-output.ts";
import { createFakeProvider } from "./_fakes/fake-provider.ts";

describe("resume and pause without a terminal", () => {
    silenceOutput();

    let fakes: ReturnType<typeof createFakeProvider>;

    const isRunning = (id: number) => fakes.harvest.entries.find((entry) => entry.id === id)?.running;

    beforeEach(() => {
        fakes = createFakeProvider();

        // Both commands only ever look at today
        const today = getTodaysDate();
        const loginTask = new EntityBuilder().withId(4321).withName("Add login page").withType(EntityType.TASK).build();
        fakes.harvest.seed({ id: 101, date: today, entity: loginTask, running: false });
        fakes.harvest.seed({ id: 102, date: today, notes: ["Stand-up"], running: false });
        fakes.harvest.seed({ id: 103, date: today, notes: ["Code review"], running: true });
    });

    it("resumes the paused timer with a given Harvest entry id", async () => {
        await resume(fakes.provider, { entryId: 102, interactive: false });

        assert.strictEqual(isRunning(102), true);
        assert.strictEqual(isRunning(101), false);
    });

    it("resumes the paused timer for a Targetprocess id", async () => {
        await resume(fakes.provider, { tpId: 4321, interactive: false });

        assert.strictEqual(isRunning(101), true);
    });

    it("refuses to guess which timer to resume, and names the choices", async () => {
        await assert.rejects(() => resume(fakes.provider, { interactive: false }), /--entry <id> or --tp <id>.*101.*102/s);

        assert.strictEqual(isRunning(101), false);
        assert.strictEqual(isRunning(102), false);
    });

    it("refuses to resume a timer that is already running", async () => {
        await assert.rejects(() => resume(fakes.provider, { entryId: 103, interactive: false }), /103/);
    });

    it("fails when Harvest refuses to resume the timer", async () => {
        fakes.harvest.refusesChanges = true;

        await assert.rejects(() => resume(fakes.provider, { entryId: 102, interactive: false }), /Harvest/);
    });

    it("fails when Harvest refuses to pause the timer", async () => {
        fakes.harvest.refusesChanges = true;

        await assert.rejects(() => pause(fakes.provider), /Harvest/);
    });
});
