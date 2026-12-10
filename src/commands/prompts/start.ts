import { confirm, input, search } from "@inquirer/prompts";

import type { Targetprocess } from "../../target-process/api.ts";

import type { HarvestProject } from "../../harvest/models/projects.ts";
import type { HarvestApi } from "../../harvest/api.ts";
import { findPreferredTask, findProject, findTask } from "../../harvest/helpers/find-project-and-task.ts";

import { getTargetprocessEntity } from "../../utils/get-tp-entity.ts";
import { log } from "../../utils/log.ts";
import type { ApiProvider } from "../../api-provider.ts";

import { CommandFailure } from "../../utils/command-failure.ts";
import { startArrayAt } from "../../utils/start-array-at.ts";

import { EntityType, type TpBookableEntity } from "../../target-process/models/tp-bookable-entity.ts";

import { askConfirm } from "./confirm.ts";
import { askHours } from "./hours.ts";

// --- Define internal interfaces  ---
interface ValueNamePair {
    value: number;
    name: string;
}

interface HarvestIdPair {
    projectId: number;
    taskId: number;
}

interface TimeSpent {
    hours: number;
    running: boolean;
}

// --- Define external interfaces and functions

export interface TimerStartDetails {
    entity: TpBookableEntity | null;
    projectId: number;
    taskId: number;
    notes: string;
    hours: number;
    running: boolean;
}

/**
 * What the command line said about the timer to start. Anything left out is asked for when
 * there is someone to ask, and otherwise defaulted or refused.
 */
export interface StartOptions {
    interactive: boolean;
    tpId?: number;
    project?: string;
    task?: string;
    notes?: string;
    hours?: number;
    stopped?: boolean;
    yes?: boolean;
}

/**
 * Work out the start-timer details from the command line, asking the user for the rest
 * @param {ApiProvider} apiProvider the general API provider service
 * @param {StartOptions} options what the command line specified
 * @returns {TimerStartDetails | null} the timer start details, or null if the user declined them
 */
export const resolveStartDetails = async (apiProvider: ApiProvider, options: StartOptions) => {
    const tp = apiProvider.getTargetprocessApi();
    const harvest = apiProvider.getHarvestApi();

    const entity = await resolveTargetprocessEntity(tp, options);

    logTpEntity(entity);

    const { projectId, taskId } = await resolveHarvestDetails(harvest, entity, options);
    const notes = options.notes ?? (options.interactive ? await askNotes() : "");
    const { hours, running } = await resolveTimeSpent(options);
    const confirmed = options.yes === true || !options.interactive || (await askConfirm());

    if (!confirmed) {
        return null;
    }

    const timerDetails: TimerStartDetails = {
        entity,
        projectId,
        taskId,
        notes,
        hours,
        running,
    };

    return timerDetails;
};

// --- Define internal functions ---

const promptTargetprocessId = async () => {
    // The user might type anything, so check the value here rather than in the prompt
    const tpEntityId = await input({ message: "Enter a Targetprocess task or bug ID" });

    if (tpEntityId.length === 0 || isNaN(Number(tpEntityId))) {
        return null;
    }

    return parseInt(tpEntityId, 10);
};

const logTpEntity = (entity: TpBookableEntity | null) => {
    if (entity === null) {
        return;
    }

    if (entity.UserStory) {
        log.info(`> user story: #${entity.UserStory.Id} ${entity.UserStory.Name}`);
    } else {
        log.info("> user story: none");
    }

    log.info(`> ${entity.ResourceType?.toLowerCase() || "UNKNOWN"}: #${entity.Id} ${entity.Name}`);
};

const getLoggableTargetprocessEntity = async (targetprocessApi: Targetprocess, id: number) => {
    const entity = await getTargetprocessEntity(targetprocessApi, id);

    if (entity === null) {
        throw new CommandFailure(`Targetprocess entity ${id} could not be found or access is forbidden.`);
    }

    if (entity.ResourceType === EntityType.USERSTORY) {
        throw new CommandFailure("You cannot log time directly to a user story");
    }

    return entity;
};

const askTargetprocessEntity = async (targetprocessApi: Targetprocess) => {
    // keep asking the question until the user gives nothing or a valid TP id
    while (true) {
        const tpEntityId = await promptTargetprocessId();

        if (tpEntityId === null) {
            log.info("Starting timer without linked Targetprocess entity");
            return null;
        }

        try {
            return await getLoggableTargetprocessEntity(targetprocessApi, tpEntityId);
        } catch (e) {
            if (!(e instanceof CommandFailure)) {
                throw e;
            }

            // say why, and ask for it again
            log.error(e.message);
        }
    }
};

const filterChoices = <T extends { name: string }>(choices: T[], term: string | undefined) => {
    if (!term) {
        return choices;
    }

    const uppercaseTerm = term.toUpperCase();

    return choices.filter((c) => c.name.toUpperCase().includes(uppercaseTerm));
};

const getChoiceIndexForName = (choices: ValueNamePair[], name: string) => {
    const totalMatch = choices.findIndex((c) => c.name.toUpperCase() === name.toUpperCase());

    if (totalMatch !== -1) {
        return totalMatch;
    }

    const startsWithMatch = choices.findIndex((c) => c.name.toUpperCase().startsWith(name.toUpperCase()));

    if (startsWithMatch !== -1) {
        return startsWithMatch;
    }

    return -1;
};

const reorderChoices = (choices: ValueNamePair[], name: string) => {
    const index = getChoiceIndexForName(choices, name);

    if (index === -1) {
        return choices;
    }

    return startArrayAt(choices, index);
};

const askProject = async (projects: HarvestProject[]) => {
    const projectChoices = projects.map((p) => ({ value: p, name: p.name }));

    return search<HarvestProject>({
        message: "Which project?",
        source: (term) => filterChoices(projectChoices, term),
    });
};

const askTaskId = async (project: HarvestProject, preferredTaskName: string) => {
    const taskChoices = project.tasks.map((t) => ({ value: t.id, name: t.name }) as ValueNamePair);
    const orderedChoices = reorderChoices(taskChoices, preferredTaskName);

    return search<number>({
        message: "What kind of task?",
        source: (term) => filterChoices(orderedChoices, term),
    });
};

const resolveProject = async (projects: HarvestProject[], options: StartOptions) => {
    if (options.project !== undefined) {
        return findProject(projects, options.project);
    }

    if (!options.interactive) {
        throw new CommandFailure("--project is required when twotime cannot prompt. Run `twotime projects` to see the choices.");
    }

    return askProject(projects);
};

const resolveTaskId = async (project: HarvestProject, tpEntity: TpBookableEntity | null, options: StartOptions) => {
    if (options.task !== undefined) {
        return findTask(project, options.task).id;
    }

    const preferredTaskName = tpEntity === null ? "Dev Management Time" : "Development";

    return options.interactive ? askTaskId(project, preferredTaskName) : findPreferredTask(project, preferredTaskName).id;
};

const resolveHarvestDetails = async (harvest: HarvestApi, tpEntity: TpBookableEntity | null, options: StartOptions) => {
    const project = await resolveProject(await harvest.getMyProjects(), options);
    const taskId = await resolveTaskId(project, tpEntity, options);

    const projectAndTaskId: HarvestIdPair = {
        projectId: project.id,
        taskId,
    };

    return projectAndTaskId;
};

const askNotes = async () => {
    return input({ message: "Notes:" });
};

const resolveTimeSpent = async (options: StartOptions) => {
    let timeSpent: TimeSpent = {
        hours: 0,
        running: true,
    };

    const hours = options.hours ?? (options.interactive ? await askHours("How many hours have you already spent on it?", 0) : 0);

    if (hours === 0) {
        if (options.stopped) {
            // Harvest starts the clock on an entry created with no hours, so there is nothing to leave stopped
            throw new CommandFailure("--stopped needs --hours greater than zero.");
        }

        return timeSpent;
    }

    // --stopped is the only way to say "no" from the command line, so without it only a person can
    const askable = options.interactive && options.stopped === undefined;
    const running = askable ? await confirm({ message: "Are you still doing this?" }) : options.stopped !== true;

    timeSpent = {
        hours,
        running,
    };

    return timeSpent;
};

const resolveTargetprocessEntity = async (targetprocessApi: Targetprocess, options: StartOptions) => {
    if (options.tpId !== undefined) {
        return getLoggableTargetprocessEntity(targetprocessApi, options.tpId);
    }

    // No id and nobody to ask is the same as leaving the prompt blank: a timer with no linked entity
    return options.interactive ? askTargetprocessEntity(targetprocessApi) : null;
};
