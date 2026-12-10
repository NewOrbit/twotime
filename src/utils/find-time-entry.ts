import type { HarvestTimeEntry } from "../harvest/models/time-entry.ts";

import { CommandFailure } from "./command-failure.ts";
import { getTimeEntryPrompt } from "./get-time-entry-prompt.ts";

/**
 * How the command line can point at one timer: by its Harvest entry id, or by the
 * Targetprocess entity it was started for.
 */
export interface TimeEntrySelector {
    entryId?: number;
    tpId?: number;
}

/**
 * Describe timers for an error message, so whoever hit the error can pick one by id.
 * @param {HarvestTimeEntry[]} entries the timers to describe
 * @returns {string} one line naming each timer and its entry id
 */
export const describeTimeEntries = (entries: HarvestTimeEntry[]) => {
    if (entries.length === 0) {
        return "none";
    }

    return entries.map((entry) => `entry ${entry.id}: ${getTimeEntryPrompt(entry).name}`).join("; ");
};

/**
 * Find the one timer the command line points at.
 * @param {HarvestTimeEntry[]} candidates the timers the command can act on
 * @param {TimeEntrySelector} selector what the command line specified
 * @param {string} kind what the candidates are, for error messages, e.g. "unfinished timers on 2026-12-10"
 * @returns {HarvestTimeEntry | null} the timer, or null if the command line did not point at one
 */
export const findTimeEntry = (candidates: HarvestTimeEntry[], selector: TimeEntrySelector, kind: string) => {
    const { entryId, tpId } = selector;

    if (entryId !== undefined && tpId !== undefined) {
        throw new CommandFailure("Use --entry or --tp, not both.");
    }

    if (entryId !== undefined) {
        const entry = candidates.find((candidate) => candidate.id === entryId);

        if (entry === undefined) {
            throw new CommandFailure(`Entry ${entryId} is not among the ${kind}: ${describeTimeEntries(candidates)}.`);
        }

        return entry;
    }

    if (tpId !== undefined) {
        const [entry, ...others] = candidates.filter((candidate) => candidate.metadata?.tpBookableEntity?.Id === tpId);

        if (entry === undefined) {
            throw new CommandFailure(`Targetprocess #${tpId} is not among the ${kind}: ${describeTimeEntries(candidates)}.`);
        }

        if (others.length > 0) {
            throw new CommandFailure(
                `Targetprocess #${tpId} has more than one of the ${kind}. Pick one with --entry: ${describeTimeEntries([entry, ...others])}.`
            );
        }

        return entry;
    }

    return null;
};
