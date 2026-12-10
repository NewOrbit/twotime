import { beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";

import { runCli } from "../src/cli.ts";
import { EntityType } from "../src/target-process/models/tp-bookable-entity.ts";
import { getTodaysDate } from "../src/utils/dates.ts";

import { EntityBuilder } from "./_builders/entity.builder.ts";
import { captureOutput } from "./_fakes/capture-output.ts";
import { createFakeProvider } from "./_fakes/fake-provider.ts";

const DATE = "2026-12-10";

describe("twotime command line", () => {
    let fakes: ReturnType<typeof createFakeProvider>;

    // Not a terminal unless a test says so, which is how an agent or a script runs twotime
    const run = (argv: string[], terminal = false) => captureOutput(() => runCli(argv, fakes.provider, "4.1.0", terminal));

    beforeEach(() => {
        fakes = createFakeProvider();
        fakes.harvest.projects = [
            {
                id: 7,
                name: "Acme Portal",
                tasks: [
                    { id: 70, name: "Development" },
                    { id: 71, name: "Meetings" },
                ],
            },
        ];

        const loginTask = {
            ...new EntityBuilder().withId(4321).withName("Add login page").withType(EntityType.TASK).build(),
            TimeRemain: 4,
        };
        fakes.targetprocess.entities = [loginTask];
    });

    it("starts a timer from flags alone", async () => {
        const { result } = await run([
            "start",
            "--tp",
            "4321",
            "--project",
            "portal",
            "--task",
            "meet",
            "--notes",
            "Pairing with Sam",
            "--hours",
            "1:30",
            "--stopped",
            "--date",
            DATE,
        ]);

        assert.strictEqual(result, 0);
        assert.deepStrictEqual(
            fakes.harvest.entries.map((entry) => [entry.projectId, entry.taskId, entry.date, entry.hours, entry.running]),
            [[7, 71, DATE, 1.5, false]]
        );
        assert.deepStrictEqual((await fakes.harvest.getTimeEntries(DATE))[0]?.notes, ["Pairing with Sam"]);
    });

    it("keeps notes that look like a flag as notes", async () => {
        const { result } = await run(["start", "--tp", "4321", "--project", "portal", "--notes", "-v2 release", "--date", DATE]);

        assert.strictEqual(result, 0);
        assert.deepStrictEqual((await fakes.harvest.getTimeEntries(DATE))[0]?.notes, ["-v2 release"]);
    });

    it("exits 1 and says which flag is missing, on stderr", async () => {
        const { result, stdout, stderr } = await run(["start", "--tp", "4321"]);

        assert.strictEqual(result, 1);
        assert.match(stderr, /--project is required/);
        assert.doesNotMatch(stdout, /--project is required/);
        assert.deepStrictEqual(fakes.harvest.entries, []);
    });

    it("does not prompt in a terminal when given --no-input", async () => {
        const { result, stderr } = await run(["start", "--tp", "4321", "--no-input"], true);

        assert.strictEqual(result, 1);
        assert.match(stderr, /--project is required/);
    });

    it("exits 1 when Harvest refuses the change", async () => {
        fakes.harvest.refusesChanges = true;

        const { result, stdout } = await run(["start", "--tp", "4321", "--project", "portal"]);

        assert.strictEqual(result, 1);
        assert.doesNotMatch(stdout, /Timer started/);
    });

    it("finishes a timer from flags alone", async () => {
        fakes.harvest.seed({ id: 101, date: DATE, entity: fakes.targetprocess.entities[0], hours: 1.5, running: true });

        const { result } = await run(["finish", "--tp", "4321", "--remaining", "0:30", "--date", DATE]);

        assert.strictEqual(result, 0);
        assert.deepStrictEqual(
            fakes.targetprocess.times.map((time) => [time.id, time.spent, time.remain]),
            [[4321, 1.5, 0.5]]
        );
    });

    it("finishes the timer named by --entry", async () => {
        fakes.harvest.seed({ id: 101, date: DATE, notes: ["Stand-up"], running: true });
        fakes.harvest.seed({ id: 102, date: DATE, notes: ["Code review"], running: true });

        const { result } = await run(["finish", "--entry", "102", "--date", DATE]);

        assert.strictEqual(result, 0);
        assert.deepStrictEqual(
            fakes.harvest.entries.map((entry) => [entry.id, entry.running]),
            [
                [101, true],
                [102, false],
            ]
        );
    });

    it("resumes the timer named by --entry", async () => {
        fakes.harvest.seed({ id: 101, date: getTodaysDate(), notes: ["Stand-up"], running: false });

        const { result } = await run(["resume", "--entry", "101"]);

        assert.strictEqual(result, 0);
        assert.strictEqual(fakes.harvest.entries[0]?.running, true);
    });

    it("writes only JSON to stdout for list --json", async () => {
        fakes.harvest.seed({ id: 101, date: DATE, entity: fakes.targetprocess.entities[0], hours: 1.5 });

        const { result, stdout } = await run(["list", "--json", "--date", DATE]);

        assert.strictEqual(result, 0);
        assert.deepStrictEqual(
            JSON.parse(stdout).entries.map((entry: { id: number; tp: { id: number } }) => [entry.id, entry.tp.id]),
            [[101, 4321]]
        );
    });

    it("accepts --no-input on a command that never prompts", async () => {
        const { result, stdout } = await run(["list", "--json", "--no-input", "--date", DATE]);

        assert.strictEqual(result, 0);
        assert.deepStrictEqual(JSON.parse(stdout).entries, []);
    });

    it("writes only JSON to stdout for projects --json", async () => {
        const { result, stdout } = await run(["projects", "--json"]);

        assert.strictEqual(result, 0);
        assert.strictEqual(JSON.parse(stdout).projects[0].name, "Acme Portal");
    });

    describe("short forms", () => {
        it("starts a timer with s and one-letter flags", async () => {
            const { result } = await run([
                "s",
                "-t",
                "4321",
                "-p",
                "portal",
                "-k",
                "meet",
                "-m",
                "Pairing with Sam",
                "-H",
                "0:45",
                "-s",
                "-d",
                DATE,
            ]);

            assert.strictEqual(result, 0);
            assert.deepStrictEqual(
                fakes.harvest.entries.map((entry) => [entry.projectId, entry.taskId, entry.date, entry.hours, entry.running]),
                [[7, 71, DATE, 0.75, false]]
            );
            assert.deepStrictEqual((await fakes.harvest.getTimeEntries(DATE))[0]?.notes, ["Pairing with Sam"]);
        });

        it("does not prompt in a terminal when given -n", async () => {
            const { result, stderr } = await run(["s", "-t", "4321", "-n"], true);

            assert.strictEqual(result, 1);
            assert.match(stderr, /--project is required/);
        });

        it("finishes every timer of the day with f -a", async () => {
            fakes.harvest.seed({ id: 101, date: DATE, notes: ["Stand-up"], running: true });
            fakes.harvest.seed({ id: 102, date: DATE, notes: ["Code review"], running: true });

            const { result } = await run(["f", "-a", "-d", DATE]);

            assert.strictEqual(result, 0);
            assert.deepStrictEqual(
                fakes.harvest.entries.map((entry) => [entry.id, entry.running]),
                [
                    [101, false],
                    [102, false],
                ]
            );
        });

        it("pauses the running timer with p", async () => {
            fakes.harvest.seed({ id: 101, date: getTodaysDate(), notes: ["Stand-up"], running: true });

            const { result } = await run(["p"]);

            assert.strictEqual(result, 0);
            assert.strictEqual(fakes.harvest.entries[0]?.running, false);
        });
    });

    const rejected: [reason: string, argv: string[]][] = [
        ["a date that is not a date", ["list", "--date", "nope"]],
        ["a Targetprocess id that is not a number", ["start", "--tp", "abc", "--project", "portal"]],
        ["hours that are not a duration", ["start", "--project", "portal", "--hours", "soon"]],
        ["hours with a duration buried in other digits", ["start", "--project", "portal", "--hours", "100:30"]],
        ["negative hours", ["start", "--project", "portal", "--hours=-1:30"]],
        ["an entry id that is not a number", ["finish", "--entry", "first"]],
        ["a time remaining that is not a duration", ["finish", "--tp", "4321", "--remaining", "lots"]],
        ["a command that does not exist", ["bogus"]],
    ];

    for (const [reason, argv] of rejected) {
        it(`exits 1 for ${reason}, changing nothing`, async () => {
            fakes.harvest.seed({
                id: 101,
                date: getTodaysDate(),
                entity: fakes.targetprocess.entities[0],
                hours: 1.5,
                running: true,
            });

            const { result } = await run(argv);

            assert.strictEqual(result, 1);
            assert.strictEqual(fakes.harvest.entries.length, 1);
            assert.strictEqual(fakes.harvest.entries[0]?.running, true);
            assert.deepStrictEqual(fakes.targetprocess.times, []);
        });
    }
});
