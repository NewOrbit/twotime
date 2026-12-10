import { createNotes } from "../../src/harvest/helpers/create-notes.ts";
import { parseNotes } from "../../src/harvest/helpers/parse-notes.ts";
import type { HarvestProject } from "../../src/harvest/models/projects.ts";
import type { HarvestTimeEntry } from "../../src/harvest/models/time-entry.ts";
import type { TpBookableEntity } from "../../src/target-process/models/tp-bookable-entity.ts";
import { CommandFailure } from "../../src/utils/command-failure.ts";

interface StoredEntry {
    id: number;
    projectId: number;
    taskId: number;
    date: string;
    notes: string;
    hours: number;
    running: boolean;
}

interface SeededEntry {
    id: number;
    date: string;
    entity?: TpBookableEntity;
    finished?: boolean;
    notes?: string[];
    hours?: number;
    running?: boolean;
}

/**
 * An in-memory Harvest with the same surface as HarvestApi. Notes are stored as the single
 * string Harvest holds and parsed on the way out, as the real wrapper does, so a timer
 * written by one command reads back the way the next command will see it.
 */
export class FakeHarvest {
    public projects: HarvestProject[] = [];
    public entries: StoredEntry[] = [];
    // When set, Harvest refuses every change, as it does for an expired token or an outage
    public refusesChanges = false;

    private nextId = 9000;

    public seed(entry: SeededEntry) {
        const metadata = entry.entity
            ? { tpBookableEntity: entry.entity, finished: entry.finished ?? false, version: "4.0.0" }
            : null;

        this.entries.push({
            id: entry.id,
            projectId: 1,
            taskId: 1,
            date: entry.date,
            notes: createNotes(metadata, entry.notes),
            hours: entry.hours ?? 1,
            running: entry.running ?? false,
        });
    }

    public async getMyProjects() {
        return this.projects;
    }

    public async getTimeEntries(date: string): Promise<HarvestTimeEntry[]> {
        return this.entries
            .filter((entry) => entry.date === date)
            .map((entry) => {
                const parsed = parseNotes(entry.notes);

                return {
                    id: entry.id,
                    project: { id: entry.projectId, name: `Project ${entry.projectId}` },
                    task: { id: entry.taskId, name: `Task ${entry.taskId}` },
                    hours: entry.hours,
                    notes: parsed.additionalNotes,
                    metadata: parsed.metadata,
                    created: `${entry.date}T09:00:00Z`,
                    running: entry.running,
                };
            });
    }

    public async startTimeEntry(projectId: number, taskId: number, date: string, notes: string, hours: number, running: boolean) {
        if (this.refusesChanges) {
            throw new CommandFailure(
                `Failed to create time entry for project ID ${projectId} and task ID ${taskId}: 401 Unauthorized`
            );
        }

        const id = this.nextId++;
        this.entries.push({ id, projectId, taskId, date, notes, hours, running });

        return id;
    }

    public async resumeTimeEntry(id: number) {
        this.change(id, "restart", (entry) => {
            entry.running = true;
        });
    }

    public async stopTimeEntry(id: number) {
        this.change(id, "stop", (entry) => {
            entry.running = false;
        });
    }

    public async updateNotes(id: number, notes: string) {
        this.change(id, "update", (entry) => {
            entry.notes = notes;
        });
    }

    private change(id: number, change: string, apply: (entry: StoredEntry) => void) {
        const entry = this.entries.find((candidate) => candidate.id === id);

        if (this.refusesChanges || entry === undefined) {
            throw new CommandFailure(`Harvest refused to ${change} entry ${id}: 401 Unauthorized`);
        }

        apply(entry);
    }
}
