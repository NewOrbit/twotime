import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { finish } from "../src/commands/finish.ts";
import { EntityType } from "../src/target-process/models/tp-bookable-entity.ts";

import { EntityBuilder } from "./_builders/entity.builder.ts";
import { silenceOutput } from "./_fakes/capture-output.ts";
import { createFakeProvider } from "./_fakes/fake-provider.ts";

const DATE = "2026-12-10";
const VERSION = "4.1.0";

describe("finish without a terminal", () => {
    silenceOutput();

    let fakes: ReturnType<typeof createFakeProvider>;

    const entryState = async (id: number) => {
        const entry = (await fakes.harvest.getTimeEntries(DATE)).find((candidate) => candidate.id === id);

        return { running: entry?.running, finished: entry?.metadata?.finished };
    };

    beforeEach(() => {
        fakes = createFakeProvider();

        const loginTask = {
            ...new EntityBuilder().withId(4321).withName("Add login page").withType(EntityType.TASK).build(),
            TimeRemain: 4,
        };
        const logoutTask = {
            ...new EntityBuilder().withId(4322).withName("Add logout page").withType(EntityType.TASK).build(),
            TimeRemain: 2,
        };
        fakes.targetprocess.entities = [loginTask, logoutTask];

        fakes.harvest.seed({ id: 101, date: DATE, entity: loginTask, hours: 1.5, running: true, notes: ["Wired up the form"] });
        fakes.harvest.seed({ id: 102, date: DATE, entity: logoutTask, hours: 0.5, running: false });
    });

    it("finishes the timer for a Targetprocess id, booking the time and the time remaining", async () => {
        await finish(VERSION, fakes.provider, DATE, { tpId: 4321, remaining: 2.5, all: false, interactive: false });

        assert.deepStrictEqual(fakes.targetprocess.times, [
            { id: 4321, spent: 1.5, remain: 2.5, description: "Wired up the form" },
        ]);
        assert.deepStrictEqual(await entryState(101), { running: false, finished: true });
        assert.deepStrictEqual(await entryState(102), { running: false, finished: false });
    });

    it("finishes the timer with a given Harvest entry id", async () => {
        await finish(VERSION, fakes.provider, DATE, { entryId: 102, remaining: 1, all: false, interactive: false });

        assert.deepStrictEqual(
            fakes.targetprocess.times.map((time) => [time.id, time.spent, time.remain]),
            [[4322, 0.5, 1]]
        );
        assert.deepStrictEqual(await entryState(102), { running: false, finished: true });
    });

    it("refuses to guess which timer to finish, and names the choices", async () => {
        await assert.rejects(
            () => finish(VERSION, fakes.provider, DATE, { all: false, interactive: false }),
            /--entry <id>, --tp <id> or --all.*101.*102/s
        );

        assert.deepStrictEqual(fakes.targetprocess.times, []);
        assert.deepStrictEqual(await entryState(101), { running: true, finished: false });
    });

    it("refuses to finish a Targetprocess timer without the time remaining", async () => {
        await assert.rejects(
            () => finish(VERSION, fakes.provider, DATE, { tpId: 4321, all: false, interactive: false }),
            /--remaining/
        );

        assert.deepStrictEqual(fakes.targetprocess.times, []);
        assert.deepStrictEqual(await entryState(101), { running: true, finished: false });
    });

    it("refuses an entry id that is not an unfinished timer on that day", async () => {
        await assert.rejects(
            () => finish(VERSION, fakes.provider, DATE, { entryId: 555, remaining: 1, all: false, interactive: false }),
            /555/
        );
    });

    it("refuses a Targetprocess id with more than one unfinished timer, and names their entry ids", async () => {
        fakes.harvest.seed({ id: 103, date: DATE, entity: fakes.targetprocess.entities[0], hours: 0.25, running: false });

        await assert.rejects(
            () => finish(VERSION, fakes.provider, DATE, { tpId: 4321, remaining: 1, all: false, interactive: false }),
            /101.*103/s
        );

        assert.deepStrictEqual(fakes.targetprocess.times, []);
    });

    it("finishes nothing with --all when a timer still needs its time remaining", async () => {
        fakes.harvest.seed({ id: 104, date: DATE, hours: 0.75, running: true, notes: ["Stand-up"] });

        await assert.rejects(() => finish(VERSION, fakes.provider, DATE, { all: true, interactive: false }), /--remaining/);

        assert.deepStrictEqual(fakes.targetprocess.times, []);
        assert.strictEqual((await entryState(104)).running, true);
    });

    it("finishes every timer with --all when none needs a time remaining", async () => {
        fakes = createFakeProvider();
        fakes.harvest.seed({ id: 104, date: DATE, hours: 0.75, running: true, notes: ["Stand-up"] });

        await finish(VERSION, fakes.provider, DATE, { all: true, interactive: false });

        assert.strictEqual((await entryState(104)).running, false);
    });

    it("refuses one time remaining for --all, which covers several timers", async () => {
        await assert.rejects(
            () => finish(VERSION, fakes.provider, DATE, { all: true, remaining: 1, interactive: false }),
            /--remaining cannot be used with --all/
        );
    });

    it("leaves the Harvest timer unfinished when Targetprocess refuses the time", async () => {
        fakes.targetprocess.refusesChanges = true;

        await assert.rejects(() =>
            finish(VERSION, fakes.provider, DATE, { tpId: 4322, remaining: 1, all: false, interactive: false })
        );

        assert.deepStrictEqual(await entryState(102), { running: false, finished: false });
    });

    it("warns against finishing again when Harvest refuses after the time is booked in Targetprocess", async () => {
        fakes.harvest.refusesChanges = true;

        await assert.rejects(
            () => finish(VERSION, fakes.provider, DATE, { tpId: 4321, remaining: 1, all: false, interactive: false }),
            /already booked in Targetprocess/
        );

        assert.strictEqual(fakes.targetprocess.times.length, 1);
    });

    it("leaves the timer unfinished when its Targetprocess entity can no longer be found", async () => {
        fakes.targetprocess.entities = [];

        await assert.rejects(
            () => finish(VERSION, fakes.provider, DATE, { entryId: 101, remaining: 1, all: false, interactive: false }),
            /4321.*could not be found/
        );

        assert.deepStrictEqual(await entryState(101), { running: true, finished: false });
    });
});
