import type { Targetprocess } from "../target-process/api.ts";

import type { ApiProvider } from "../api-provider.ts";

import type { HarvestApi } from "../harvest/api.ts";
import { createNotes } from "../harvest/helpers/create-notes.ts";

import { CommandFailure } from "../utils/command-failure.ts";
import { log } from "../utils/log.ts";

import { EntityType, type TpBookableEntity } from "../target-process/models/tp-bookable-entity.ts";

import { resolveFinishDetails, type FinishOptions, type FinishTimerRequest } from "./prompts/finish.ts";

const TimeIssueCheck = {
    LogTimeDirectly: "LogTimeDirectly",
    LogTimeToUserStory: "LogTimeToUserStory",
    CantLogTime: "CantLogTime",
} as const;

type TimeIssueCheck = (typeof TimeIssueCheck)[keyof typeof TimeIssueCheck];

const stopHarvestTimer = async (
    harvestApi: HarvestApi,
    request: FinishTimerRequest,
    packageVersion: string,
    timeBooked: boolean
) => {
    log.info(`> Updating Harvest`);

    const timeEntry = request.timeEntry;

    try {
        if (timeEntry.metadata !== null) {
            timeEntry.metadata.finished = true;
            timeEntry.metadata.version = packageVersion;

            const notes = createNotes(timeEntry.metadata, timeEntry.notes);

            await harvestApi.updateNotes(timeEntry.id, notes);
        }

        // if the timer is running, it needs to be stopped
        if (timeEntry.running) {
            await harvestApi.stopTimeEntry(timeEntry.id);
        }
    } catch (e) {
        if (!timeBooked || !(e instanceof CommandFailure)) {
            throw e;
        }

        // Targetprocess is updated first, so by now a retry of the whole command would book the same time twice
        throw new CommandFailure(
            `${e.message}\nIts time is already booked in Targetprocess, so fix the entry in Harvest rather than finishing it again.`
        );
    }
};

// Check where time is issued for a given TP entity
const checkTargetprocessTimeEntity = async (targetprocessApi: Targetprocess, tpEntity: TpBookableEntity) => {
    // if it's not a bug, we always log the time directly
    if (tpEntity.ResourceType !== EntityType.BUG) {
        return TimeIssueCheck.LogTimeDirectly;
    }

    // It is a bug so check its configuration for issuing time
    if (!tpEntity.Project) {
        throw new CommandFailure(`TP BUG ID ${tpEntity.Id} HAS NO PROJECT DETAILS - REPORT THIS.`);
    }

    const issueTimeTo = await targetprocessApi.getCustomValueForProject<string>(tpEntity.Project.Id, "IssueTime to");

    if (issueTimeTo === "none") {
        log.info(`Project ${tpEntity.Project.Name} (${tpEntity.Project.Id}) is not configured to log issue time`);
        return TimeIssueCheck.CantLogTime;
    }

    if (issueTimeTo === "User story") {
        log.info(`Project ${tpEntity.Project.Name} (${tpEntity.Project.Id}) is configured to log issue time to the user story`);
        return TimeIssueCheck.LogTimeToUserStory;
    }

    log.info(`Project ${tpEntity.Project.Name} (${tpEntity.Project.Id}) is configured to log issue time to the issue`);

    return TimeIssueCheck.LogTimeDirectly;
};

const getTargetprocessNotes = (request: FinishTimerRequest, tpEntity: TpBookableEntity, isUserStory: boolean) => {
    if (isUserStory && tpEntity.UserStory) {
        const entityDescription = tpEntity.UserStory.ResourceType?.toLowerCase() || "UNKNOWN ENTITY TYPE";
        return `time spent on ${entityDescription} #${tpEntity.UserStory.Id}`;
    }

    if (request.timeEntry.notes.length > 0) {
        return request.timeEntry.notes.join("\n");
    }

    return "-";
};

// Returns true if time was booked in Targetprocess
const updateTargetprocess = async (targetprocessApi: Targetprocess, request: FinishTimerRequest) => {
    if (request.tpEntity === null) {
        return false;
    }

    log.info(`> Updating Targetprocess`);

    const timeEntity = request.tpEntity;
    const timeIssueDirective = await checkTargetprocessTimeEntity(targetprocessApi, timeEntity);
    if (timeIssueDirective === TimeIssueCheck.CantLogTime) {
        return false;
    }

    const notes = getTargetprocessNotes(request, timeEntity, timeIssueDirective === TimeIssueCheck.LogTimeToUserStory);

    if (timeEntity.ResourceType === EntityType.TASK && request.timeRemaining === 0 && timeEntity.Project?.Process?.Id) {
        await targetprocessApi.setTaskState(timeEntity.Id, "Done", timeEntity.Project.Process.Id);
    }

    await targetprocessApi.addTime(
        timeEntity.Id,
        request.timeEntry.hours,
        request.timeRemaining || 0,
        new Date(request.timeEntry.created),
        notes
    );

    return true;
};

const getTimerDisplayName = (request: FinishTimerRequest) => {
    if (request.tpEntity === null) {
        return `"${request.timeEntry.notes[0] || "no description"}"`;
    }

    return `#${request.tpEntity.Id}`;
};

export const finish = async (packageVersion: string, apiProvider: ApiProvider, date: string, options: FinishOptions) => {
    const finishTimerRequests = await resolveFinishDetails(apiProvider, date, options);

    const harvestApi = apiProvider.getHarvestApi();
    const targetprocessApi = apiProvider.getTargetprocessApi();

    for (const request of finishTimerRequests) {
        log.info(`Finishing timer for ${getTimerDisplayName(request)}`);

        const timeBooked = await updateTargetprocess(targetprocessApi, request);

        await stopHarvestTimer(harvestApi, request, packageVersion, timeBooked);

        log.info(`> Timer finished\n`);
    }

    const pluralSuffix = finishTimerRequests.length === 1 ? "" : "s";
    log.info(`Finished ${finishTimerRequests.length} timer${pluralSuffix}.`);
};
