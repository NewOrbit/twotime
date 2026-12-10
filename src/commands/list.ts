import chalk from "chalk";

import type { ApiProvider } from "../api-provider.ts";

import { log } from "../utils/log.ts";

import type { HarvestTimeEntry } from "../harvest/models/time-entry.ts";

const getTypeForEntry = (entry: HarvestTimeEntry) => {
    let resType = "";
    if (entry.metadata) {
        resType = entry.metadata.tpBookableEntity?.ResourceType?.toString() || "";
    }

    return resType || chalk.gray("n/a");
};

const getTextForEntry = (entry: HarvestTimeEntry) => {
    if (entry.metadata && entry.metadata.tpBookableEntity) {
        return `${entry.metadata.tpBookableEntity.Name} (#${entry.metadata.tpBookableEntity.Id})`;
    }

    // an entry can have no notes at all; fall back rather than passing undefined
    // into log.table, which the `table` package rejects. Deliberately ?? and not ||,
    // so a note that is legitimately the empty string still renders as an empty cell.
    return entry.notes[0] ?? chalk.gray("n/a");
};

const getStatusForEntry = (entry: HarvestTimeEntry) => {
    return entry.running ? "running" : chalk.gray("paused");
};

const getTableRowForEntry = (entry: HarvestTimeEntry) => {
    return [getTypeForEntry(entry), getTextForEntry(entry), entry.hours.toFixed(2), getStatusForEntry(entry)];
};

// The ids are what the other commands take: `id` for --entry, `tp.id` for --tp, and the
// project and task for --project and --task
const getJsonForEntry = (entry: HarvestTimeEntry) => {
    const entity = entry.metadata?.tpBookableEntity ?? null;

    return {
        id: entry.id,
        hours: entry.hours,
        running: entry.running,
        finished: entry.metadata?.finished ?? false,
        notes: entry.notes,
        project: entry.project,
        task: entry.task,
        tp: entity === null ? null : { id: entity.Id, type: entity.ResourceType ?? null, name: entity.Name },
    };
};

export const list = async (apiProvider: ApiProvider, date: string, json = false) => {
    const harvestApi = apiProvider.getHarvestApi();

    const entries = await harvestApi.getTimeEntries(date);

    // sort them into chronological order
    entries.sort((a, b) => new Date(a.created).getMilliseconds() - new Date(b.created).getMilliseconds());

    const total = entries.reduce((accumulator, entry) => accumulator + entry.hours, 0);

    if (json) {
        log.json({ date, totalHours: total, entries: entries.map(getJsonForEntry) });
        return;
    }

    const rows = entries.map(getTableRowForEntry);

    log.table(["Entity Type", "Title", "Hours", "Status"], rows);
    log.info(`Total: ${total.toFixed(2)}`);
};
