import { select } from "@inquirer/prompts";

import type { ApiProvider } from "../api-provider.ts";

import type { HarvestTimeEntry } from "../harvest/models/time-entry.ts";

import { CommandFailure } from "../utils/command-failure.ts";
import { getTodaysDate } from "../utils/dates.ts";
import { describeTimeEntries, findTimeEntry, type TimeEntrySelector } from "../utils/find-time-entry.ts";
import { getTimeEntryPrompt } from "../utils/get-time-entry-prompt.ts";
import { log } from "../utils/log.ts";
import { isPausedAndUnfinished } from "../utils/is-paused-and-unfinished.ts";

/**
 * What the command line said about the timer to resume. Without a timer named, the user is
 * asked when there is someone to ask, and otherwise the command is refused.
 */
export interface ResumeOptions extends TimeEntrySelector {
    interactive: boolean;
}

const askTimeEntry = async (nonRunning: HarvestTimeEntry[]) => {
    const prompts = nonRunning.map(getTimeEntryPrompt);

    return select<HarvestTimeEntry>({
        message: "Which timer would you like to resume?",
        choices: prompts,
    });
};

export const resume = async (apiProvider: ApiProvider, options: ResumeOptions) => {
    const date = getTodaysDate();
    const harvestApi = apiProvider.getHarvestApi();

    const entries = await harvestApi.getTimeEntries(date);

    const nonRunning = entries.filter(isPausedAndUnfinished);

    let timeEntry = findTimeEntry(nonRunning, options, "paused unfinished timers today");

    if (timeEntry === null) {
        if (nonRunning.length === 0) {
            log.info("You have no non-running unfinished timers");
            return;
        }

        if (!options.interactive) {
            throw new CommandFailure(
                `Pass --entry <id> or --tp <id> to say which timer to resume. Paused timers today: ${describeTimeEntries(nonRunning)}.`
            );
        }

        timeEntry = await askTimeEntry(nonRunning);
    }

    log.info("Resuming Harvest timer");
    await harvestApi.resumeTimeEntry(timeEntry.id);
    log.info("> Timer resumed");
};
