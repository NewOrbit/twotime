import { createNoteMetadata, createNotes } from "../harvest/helpers/create-notes.ts";

import type { ApiProvider } from "../api-provider.ts";

import { log } from "../utils/log.ts";

import { EntityType } from "../target-process/models/tp-bookable-entity.ts";

import { resolveStartDetails, type StartOptions } from "./prompts/start.ts";

export const start = async (packageVersion: string, apiProvider: ApiProvider, date: string, options: StartOptions) => {
    const details = await resolveStartDetails(apiProvider, options);

    if (details === null) {
        log.info("No timer started");
        return;
    }

    const noteInformation = createNoteMetadata(details.entity, packageVersion);
    const notes = createNotes(noteInformation, [details.notes]);

    const harvestApi = apiProvider.getHarvestApi();
    const targetprocessApi = apiProvider.getTargetprocessApi();

    log.info("Starting Harvest timer...");
    await harvestApi.startTimeEntry(details.projectId, details.taskId, date, notes, details.hours, details.running);

    if (
        details.entity &&
        details.entity.Id &&
        details.entity.ResourceType === EntityType.TASK &&
        details.entity.EntityState?.Name &&
        (details.entity.EntityState.Name.toUpperCase() === "OPEN" ||
            details.entity.EntityState.Name.toUpperCase() === "DEV READY") &&
        details.entity.Project?.Process.Id
    ) {
        try {
            await targetprocessApi.setTaskState(details.entity.Id, "In Progress", details.entity.Project.Process.Id);
        } catch (e) {
            // The timer exists by now. Failing here would invite a retry, and a retry would start a second timer.
            log.warn(
                `Targetprocess task #${details.entity.Id} was not moved to In Progress: ${e instanceof Error ? e.message : "unknown error"}`
            );
        }
    }

    log.info("> Timer started");
};
