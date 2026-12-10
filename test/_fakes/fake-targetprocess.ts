import { TargetprocessApiError } from "../../src/target-process/api-error.ts";
import { EntityType, type TpBookableEntity } from "../../src/target-process/models/tp-bookable-entity.ts";

interface BookedTime {
    id: number;
    spent: number;
    remain: number;
    description: string;
}

/**
 * An in-memory Targetprocess with the same surface as the Targetprocess wrapper. Like the
 * real API, looking an entity up under the wrong type is a 404.
 */
export class FakeTargetprocess {
    public entities: TpBookableEntity[] = [];
    public times: BookedTime[] = [];
    public states: { id: number; state: string }[] = [];
    public issueTimeTo: string | null = null;
    // When set, Targetprocess refuses every change, as it does for an expired token or an outage
    public refusesChanges = false;

    public async getTask(id: number) {
        return this.find(id, EntityType.TASK);
    }

    public async getBug(id: number) {
        return this.find(id, EntityType.BUG);
    }

    public async getStory(id: number) {
        return this.find(id, EntityType.USERSTORY);
    }

    public async setTaskState(id: number, state: string) {
        this.refuseIfDown();
        this.states.push({ id, state });
    }

    public async addTime(id: number, spent: number, remain: number, _date: Date, description: string) {
        this.refuseIfDown();
        this.times.push({ id, spent, remain, description });
    }

    public async getCustomValueForProject() {
        return this.issueTimeTo;
    }

    private find(id: number, type: EntityType) {
        const entity = this.entities.find((candidate) => candidate.Id === id && candidate.ResourceType === type);

        if (entity === undefined) {
            throw new TargetprocessApiError(404, "Not Found");
        }

        return entity;
    }

    private refuseIfDown() {
        if (this.refusesChanges) {
            throw new TargetprocessApiError(500, "Internal Server Error");
        }
    }
}
