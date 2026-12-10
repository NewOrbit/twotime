/**
 * Turn what the command line said about a Harvest project or task into the real thing,
 * for when there is no search prompt to pick it from.
 */

import { CommandFailure } from "../../utils/command-failure.ts";
import { matchByName } from "../../utils/match-by-name.ts";

import type { HarvestProject, HarvestTask } from "../models/projects.ts";

const describeChoices = (choices: { id: number; name: string }[]) => choices.map((c) => `${c.name} (id ${c.id})`).join(", ");

// `kind` says what is being looked for, and `ifNone` what to tell someone whose text fits nothing
const findOne = <T extends { id: number; name: string }>(choices: T[], wanted: string, kind: string, ifNone: string) => {
    const match = matchByName(choices, wanted);

    switch (match.kind) {
        case "found":
            return match.item;
        case "ambiguous":
            throw new CommandFailure(
                `"${wanted}" matches more than one ${kind}: ${describeChoices(match.candidates)}. Use the full name or the id.`
            );
        default:
            throw new CommandFailure(`No ${kind} matches "${wanted}". ${ifNone}`);
    }
};

const describeTasks = (project: HarvestProject) => `Its tasks: ${describeChoices(project.tasks)}.`;

export const findProject = (projects: HarvestProject[], wanted: string): HarvestProject =>
    findOne(projects, wanted, "Harvest project", "Run `twotime projects` to see the choices.");

export const findTask = (project: HarvestProject, wanted: string): HarvestTask =>
    findOne(project.tasks, wanted, `task on "${project.name}"`, describeTasks(project));

// With nobody to ask, take the task the prompt would have offered first, as long as the project has exactly one
export const findPreferredTask = (project: HarvestProject, preferredTaskName: string): HarvestTask => {
    const match = matchByName(project.tasks, preferredTaskName);

    if (match.kind !== "found") {
        throw new CommandFailure(
            `--task is required: "${project.name}" has no single "${preferredTaskName}" task. ${describeTasks(project)}`
        );
    }

    return match.item;
};
