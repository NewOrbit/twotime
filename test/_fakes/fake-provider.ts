import type { ApiProvider } from "../../src/api-provider.ts";

import { FakeHarvest } from "./fake-harvest.ts";
import { FakeTargetprocess } from "./fake-targetprocess.ts";

// The commands only ever reach for the two API wrappers, so a structural stand-in is enough
// and avoids constructing a real Configstore.
export const createFakeProvider = () => {
    const harvest = new FakeHarvest();
    const targetprocess = new FakeTargetprocess();

    const provider = {
        getHarvestApi: () => harvest,
        getTargetprocessApi: () => targetprocess,
    } as unknown as ApiProvider;

    return { harvest, targetprocess, provider };
};
