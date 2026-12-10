import type { ApiProvider } from "../api-provider.ts";

import { log } from "../utils/log.ts";

/**
 * List the Harvest projects and tasks a timer can be started against, which is what the
 * search prompts of `start` show and what its --project and --task flags accept.
 * @param {ApiProvider} apiProvider the general API provider service
 * @param {boolean} json true to print JSON instead of text
 */
export const projects = async (apiProvider: ApiProvider, json: boolean) => {
    const myProjects = await apiProvider.getHarvestApi().getMyProjects();

    if (json) {
        log.json({ projects: myProjects });
        return;
    }

    for (const project of myProjects) {
        log.plain(`${project.name} (id ${project.id})`);

        for (const task of project.tasks) {
            log.plain(`    ${task.name} (id ${task.id})`);
        }
    }
};
