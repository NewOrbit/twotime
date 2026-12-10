import { select } from "@inquirer/prompts";

import type { Targetprocess } from "../../target-process/api.ts";

import type { TpBookableEntity } from "../../target-process/models/tp-bookable-entity.ts";

import type { HarvestApi } from "../../harvest/api.ts";
import type { HarvestTimeEntry } from "../../harvest/models/time-entry.ts";

import { log } from "../../utils/log.ts";

import { CommandFailure } from "../../utils/command-failure.ts";
import { describeTimeEntries, findTimeEntry, type TimeEntrySelector } from "../../utils/find-time-entry.ts";
import { getTargetprocessEntity } from "../../utils/get-tp-entity.ts";
import { getTimeEntryPrompt } from "../../utils/get-time-entry-prompt.ts";
import { isRunningOrUnfinished } from "../../utils/is-running-or-unfinished.ts";

import type { ApiProvider } from "../../api-provider.ts";

import { askHours } from "./hours.ts";

export interface FinishTimerRequest {
    timeEntry: HarvestTimeEntry;
    tpEntity: TpBookableEntity | null;
    timeRemaining: number | null;
}

/**
 * What the command line said about the timers to finish. Anything left out is asked for
 * when there is someone to ask, and otherwise refused.
 */
export interface FinishOptions extends TimeEntrySelector {
    interactive: boolean;
    all: boolean;
    remaining?: number;
}

/**
 * Work out which timers to finish and their time remaining, asking the user for the rest.
 * Every question is settled here, before anything is changed, so a refusal leaves all timers as they were.
 * @param {ApiProvider} apiProvider the general API provider service
 * @param {string} date the date of the timer(s) in the form YYYY-MM-DD
 * @param {FinishOptions} options what the command line specified
 * @returns {FinishTimerRequest[]} an array of finish timer requests
 */
export const resolveFinishDetails = async (apiProvider: ApiProvider, date: string, options: FinishOptions) => {
    if (options.all && (options.entryId !== undefined || options.tpId !== undefined)) {
        throw new CommandFailure("--all cannot be used with --entry or --tp.");
    }

    if (options.all && options.remaining !== undefined) {
        throw new CommandFailure(
            "--remaining cannot be used with --all, which can cover several timers. Finish them one at a time."
        );
    }

    const harvestApi = apiProvider.getHarvestApi();
    const timeEntries = await getTimeEntries(harvestApi, date, options);

    const targetprocessApi = apiProvider.getTargetprocessApi();
    const finishDetails: FinishTimerRequest[] = [];

    for (const timeEntry of timeEntries) {
        const tpEntity = await getTargetprocessEntityForEntry(targetprocessApi, timeEntry);
        const timeRemaining = await resolveTimeRemaining(tpEntity, timeEntry, options);

        finishDetails.push({
            tpEntity,
            timeEntry,
            timeRemaining,
        });
    }

    return finishDetails;
};

// There is deliberately no default: whoever finishes the timer has to state the time remaining
const requireTimeRemaining = async (
    question: string,
    projectedTimeRemaining: number,
    timeEntry: HarvestTimeEntry,
    options: FinishOptions
) => {
    if (options.remaining !== undefined) {
        return options.remaining;
    }

    if (!options.interactive) {
        throw new CommandFailure(
            `Entry ${timeEntry.id} needs its time remaining, and TP says ${projectedTimeRemaining.toFixed(2)} hours.` +
                ` Finish it with \`twotime finish --entry ${timeEntry.id} --remaining <hours>\`.`
        );
    }

    return askHours(question);
};

const resolveTimeRemaining = async (tpEntity: TpBookableEntity | null, timeEntry: HarvestTimeEntry, options: FinishOptions) => {
    if (tpEntity === null || timeEntry.metadata === null || tpEntity.TimeRemain === undefined) {
        return null;
    }

    log.info(`${timeEntry.metadata.tpBookableEntity?.Name} (#${timeEntry.metadata.tpBookableEntity?.Id})`);

    let hoursRemaining = 0.0;
    const projectedTimeRemaining = tpEntity.TimeRemain - timeEntry.hours;
    if (projectedTimeRemaining < -0.016) {
        // The projected time remaining is more than a minute over (allows for rounding error and time taken to go through this process)
        log.warn(
            `The time entered exceeds that remaining in TP by ${-projectedTimeRemaining.toFixed(2)} hours.` +
                " Please ensure your tech lead (or PM) is aware."
        );
        hoursRemaining = await requireTimeRemaining(
            "How much time remaining? [no default]",
            projectedTimeRemaining,
            timeEntry,
            options
        );
    } else {
        // Normal case of no overrun at this point
        hoursRemaining = await requireTimeRemaining(
            `How much time remaining? (No default; TP says ${projectedTimeRemaining.toFixed(2)} hours)`,
            projectedTimeRemaining,
            timeEntry,
            options
        );
        const excess = hoursRemaining - projectedTimeRemaining;
        if (excess > 0.016) {
            log.warn(
                `The time entered will exceed that remaining in TP by ${excess.toFixed(2)} hours. Please ensure your tech lead (or PM) is aware.`
            );
        }
    }

    return hoursRemaining;
};

const getTimeEntries = async (harvestApi: HarvestApi, date: string, options: FinishOptions) => {
    const entries = await harvestApi.getTimeEntries(date);

    const unfinished = entries.filter(isRunningOrUnfinished);

    const chosen = findTimeEntry(unfinished, options, `unfinished timers on ${date}`);

    if (chosen !== null) {
        return [chosen];
    }

    if (unfinished.length === 0) {
        log.info(`There are no non-running unfinished time entries on ${date}.`);
        return [];
    }

    if (options.all) {
        return unfinished;
    }

    if (!options.interactive) {
        throw new CommandFailure(
            `Pass --entry <id>, --tp <id> or --all to say which timer to finish. Unfinished timers on ${date}: ${describeTimeEntries(unfinished)}.`
        );
    }

    const prompts = unfinished.map(getTimeEntryPrompt);

    const timeEntry = await select<HarvestTimeEntry>({
        message: "Which timer would you like to finish?",
        choices: prompts,
    });

    return [timeEntry];
};

const getTargetprocessEntityForEntry = async (targetprocessApi: Targetprocess, timeEntry: HarvestTimeEntry) => {
    if (timeEntry.metadata === null || timeEntry.metadata.tpBookableEntity === null) {
        return null;
    }

    const tpId = timeEntry.metadata.tpBookableEntity.Id;
    const tpEntity = await getTargetprocessEntity(targetprocessApi, tpId);

    if (tpEntity === null) {
        // Finishing it anyway would mark the timer as done in Harvest with its time booked nowhere
        throw new CommandFailure(
            `Entry ${timeEntry.id} was started for Targetprocess #${tpId}, which could not be found, so its time cannot be booked.`
        );
    }

    return tpEntity;
};
