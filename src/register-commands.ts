import type { Command } from "commander";

import type { ApiProvider } from "./api-provider.ts";

import { start } from "./commands/start.ts";
import { finish } from "./commands/finish.ts";
import { auth } from "./commands/auth.ts";
import { resume } from "./commands/resume.ts";
import { pause } from "./commands/pause.ts";
import { list } from "./commands/list.ts";
import { projects } from "./commands/projects.ts";

import { CommandFailure } from "./utils/command-failure.ts";
import { getTodaysDate, getDateInPast, isValidDate } from "./utils/dates.ts";
import { parseHours } from "./utils/parse-hours.ts";
import { runCommand } from "./utils/run-command.ts";

// The options as commander hands them over: every value is the text from the command line
interface DateFlags {
    date?: string;
    offset?: string;
}

interface InputFlags {
    // false only for --no-input
    input?: boolean;
}

interface StartFlags extends DateFlags, InputFlags {
    tp?: string;
    project?: string;
    task?: string;
    notes?: string;
    hours?: string;
    stopped?: boolean;
    yes?: boolean;
}

interface FinishFlags extends DateFlags, InputFlags {
    all?: boolean;
    entry?: string;
    tp?: string;
    remaining?: string;
}

interface ResumeFlags extends InputFlags {
    entry?: string;
    tp?: string;
}

interface ListFlags extends DateFlags {
    json?: boolean;
}

const getDateForCommand = (flags: DateFlags) => {
    if (flags.date == null && flags.offset == null) {
        return getTodaysDate();
    }

    const offset = parseInt(flags.offset ?? "", 10);

    if (isFinite(offset) && offset > 0) {
        return getDateInPast(offset);
    }

    if (flags.date !== undefined && isValidDate(flags.date)) {
        return flags.date;
    }

    throw new CommandFailure("Invalid date provided. Use YYYY-MM-DD");
};

const getIdForOption = (value: string | undefined, name: string) => {
    if (value === undefined) {
        return undefined;
    }

    if (!/^\d+$/.test(value)) {
        throw new CommandFailure(`Invalid ${name} provided. Must be a number`);
    }

    return parseInt(value, 10);
};

const getHoursForOption = (value: string | undefined, flag: string) => {
    if (value === undefined) {
        return undefined;
    }

    const hours = parseHours(value);

    if (hours === null) {
        throw new CommandFailure(`Invalid ${flag} provided. Use hours as 1.5 or 1:30`);
    }

    return hours;
};

const dateFlagConfig = {
    flags: "-d, --date <date>",
    description: "specify a date in YYYY-MM-DD format",
};

const offsetFlagConfig = {
    flags: "-o, --offset <offset>",
    description: "specify a positive number of days in the past",
};

const allFlagConfig = {
    flags: "-a, --all",
    description: "finish all of a day's timers",
};

const tpFlags = "-t, --tp <id>";

const tpFlagConfig = {
    flags: tpFlags,
    description: "Start a timer for a given TP id",
};

const timerTpFlagConfig = {
    flags: tpFlags,
    description: "pick the timer by the TP id it was started for",
};

const entryFlagConfig = {
    flags: "-e, --entry <id>",
    description: "pick the timer by its Harvest entry id, as shown by `twotime list --json`",
};

const noInputFlagConfig = {
    flags: "-n, --no-input",
    description: "never prompt: work from the flags alone and fail if something is missing",
};

const jsonFlagConfig = {
    flags: "-j, --json",
    description: "print JSON instead of text",
};

const startHelp = `
Anything not given as a flag is asked for. Without a terminal, or with --no-input, nothing
is asked: --project is required, --task falls back to Development (Dev Management Time
when there is no --tp) and the other flags to empty.

Example:
  twotime start --tp 12345 --project "Acme Portal" --notes "Login form" --no-input`;

const finishHelp = `
Without a terminal, or with --no-input, nothing is asked: name the timer with --entry or
--tp, or use --all. A timer linked to Targetprocess also needs --remaining, so --all only
works when no timer needs one.

Example:
  twotime finish --tp 12345 --remaining 1:30 --no-input`;

const resumeHelp = `
Without a terminal, or with --no-input, nothing is asked: name the timer with --entry or --tp.

Example:
  twotime resume --tp 12345 --no-input`;

export const registerCommands = (commander: Command, apiProvider: ApiProvider, packageVersion: string, hasTerminal: boolean) => {
    const canPrompt = (flags: InputFlags) => hasTerminal && flags.input !== false;

    commander
        .command("start")
        .alias("s")
        .description("start a timer")
        .option(dateFlagConfig.flags, dateFlagConfig.description)
        .option(offsetFlagConfig.flags, offsetFlagConfig.description)
        .option(tpFlagConfig.flags, tpFlagConfig.description)
        .option("-p, --project <name>", "the Harvest project: its name, part of its name, or its id")
        .option("-k, --task <name>", "the Harvest task on that project: its name, part of its name, or its id")
        .option("-m, --notes <text>", "notes for the timer")
        .option("-H, --hours <hours>", "time already spent, as 1.5 or 1:30")
        .option("-s, --stopped", "with --hours, record the time without leaving the timer running")
        .option("-y, --yes", "do not ask for confirmation")
        .option(noInputFlagConfig.flags, noInputFlagConfig.description)
        .addHelpText("after", startHelp)
        .action((flags: StartFlags) =>
            runCommand(() =>
                start(packageVersion, apiProvider, getDateForCommand(flags), {
                    interactive: canPrompt(flags),
                    tpId: getIdForOption(flags.tp, "Targetprocess ID"),
                    project: flags.project,
                    task: flags.task,
                    notes: flags.notes,
                    hours: getHoursForOption(flags.hours, "--hours"),
                    stopped: flags.stopped,
                    yes: flags.yes,
                })
            )
        );

    commander
        .command("finish")
        .alias("f")
        .description("finish a timer")
        .option(dateFlagConfig.flags, dateFlagConfig.description)
        .option(offsetFlagConfig.flags, offsetFlagConfig.description)
        .option(allFlagConfig.flags, allFlagConfig.description)
        .option(entryFlagConfig.flags, entryFlagConfig.description)
        .option(timerTpFlagConfig.flags, timerTpFlagConfig.description)
        .option("-r, --remaining <hours>", "time remaining on the TP entity, as 1.5 or 1:30")
        .option(noInputFlagConfig.flags, noInputFlagConfig.description)
        .addHelpText("after", finishHelp)
        .action((flags: FinishFlags) =>
            runCommand(() =>
                finish(packageVersion, apiProvider, getDateForCommand(flags), {
                    interactive: canPrompt(flags),
                    all: flags.all === true,
                    entryId: getIdForOption(flags.entry, "entry ID"),
                    tpId: getIdForOption(flags.tp, "Targetprocess ID"),
                    remaining: getHoursForOption(flags.remaining, "--remaining"),
                })
            )
        );

    commander
        .command("resume")
        .alias("r")
        .description("resume a timer")
        .option(entryFlagConfig.flags, entryFlagConfig.description)
        .option(timerTpFlagConfig.flags, timerTpFlagConfig.description)
        .option(noInputFlagConfig.flags, noInputFlagConfig.description)
        .addHelpText("after", resumeHelp)
        .action((flags: ResumeFlags) =>
            runCommand(() =>
                resume(apiProvider, {
                    interactive: canPrompt(flags),
                    entryId: getIdForOption(flags.entry, "entry ID"),
                    tpId: getIdForOption(flags.tp, "Targetprocess ID"),
                })
            )
        );

    commander
        .command("pause")
        .alias("p")
        .description("pause the currently running timer")
        .option(noInputFlagConfig.flags, noInputFlagConfig.description)
        .action(() => runCommand(() => pause(apiProvider)));

    commander
        .command("list")
        .alias("l")
        .description("list a day's timesheet")
        .option(dateFlagConfig.flags, dateFlagConfig.description)
        .option(offsetFlagConfig.flags, offsetFlagConfig.description)
        .option(jsonFlagConfig.flags, jsonFlagConfig.description)
        .option(noInputFlagConfig.flags, noInputFlagConfig.description)
        .action((flags: ListFlags) => runCommand(() => list(apiProvider, getDateForCommand(flags), flags.json === true)));

    commander
        .command("projects")
        .alias("pr")
        .description("list the Harvest projects and tasks a timer can be started against")
        .option(jsonFlagConfig.flags, jsonFlagConfig.description)
        .option(noInputFlagConfig.flags, noInputFlagConfig.description)
        .action((flags: { json?: boolean }) => runCommand(() => projects(apiProvider, flags.json === true)));

    commander
        .command("auth")
        .alias("a")
        .description("authenticate to harvest and targetprocess")
        .action(() => runCommand(() => auth(apiProvider)));

    commander.on("command:*", () => {
        throw new CommandFailure(`Invalid command: ${commander.args.join(" ")}\nSee --help for a list of available commands.`);
    });
};
