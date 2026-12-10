import Configstore from "configstore";

import { Targetprocess } from "./target-process/api.ts";

import { HarvestApi } from "./harvest/api.ts";

import { CommandFailure } from "./utils/command-failure.ts";
import { log } from "./utils/log.ts";

interface HarvestConfig {
    accessToken: string;
    accountId: number;
}

export interface TargetprocessConfig {
    accessToken: string;
    subdomain: string;
}

const CONFIG_KEYS = {
    TWOTIME: "twotime",
    HARVEST: "harvest",
    TARGETPROCESS: "targetprocess",
};

export class ApiProvider {
    private store: Configstore;
    private harvestApi: HarvestApi | null;
    private targetprocessApi: Targetprocess | null;
    private storeAnnounced = false;

    // An optional DI makes testing a little easier.
    constructor(store?: Configstore) {
        this.store = store || new Configstore(CONFIG_KEYS.TWOTIME);

        this.harvestApi = null;
        this.targetprocessApi = null;
    }

    public getHarvestApi() {
        if (this.harvestApi !== null) {
            return this.harvestApi;
        }

        const config = this.getHarvestConfig();

        if (config === null || config.accessToken === null || config.accountId === null) {
            throw new CommandFailure("Harvest authentication not configured correctly.\nUse `twotime auth` to authenticate.");
        }

        const api = new HarvestApi(config.accessToken, config.accountId);

        this.harvestApi = api;

        return this.harvestApi;
    }

    public getTargetprocessApi() {
        if (this.targetprocessApi !== null) {
            return this.targetprocessApi;
        }

        const tpConfig = this.getTargetprocessConfig();
        if (tpConfig === null || !tpConfig.accessToken || !tpConfig.subdomain) {
            throw new CommandFailure("Targetprocess authentication not configured correctly.\nUse `twotime auth` to authenticate.");
        }

        const api = new Targetprocess(tpConfig.subdomain, tpConfig.accessToken);
        this.targetprocessApi = api;

        return this.targetprocessApi;
    }

    public setHarvestConfig(config: HarvestConfig) {
        this.announceStore();
        this.store.set(CONFIG_KEYS.HARVEST, config);
    }

    public setTargetprocessConfig(config: TargetprocessConfig) {
        this.announceStore();
        this.store.set(CONFIG_KEYS.TARGETPROCESS, config);
    }

    // Say where the config lives the first time it is used, rather than on every run including --help
    private announceStore() {
        if (!this.storeAnnounced) {
            this.storeAnnounced = true;
            log.diagnostic(`Getting config from ${this.store.path}`);
        }
    }

    private getHarvestConfig() {
        this.announceStore();
        const config = this.store.get<HarvestConfig>(CONFIG_KEYS.HARVEST);

        if (!config) {
            return null;
        }

        return config;
    }

    private getTargetprocessConfig() {
        const defaultSubdomain = "neworbit";
        this.announceStore();
        const config = this.store.get<TargetprocessConfig>(CONFIG_KEYS.TARGETPROCESS);
        if (!config) {
            return null;
        }

        // Existing configs won't have subdomain setting, so put it there with existing default.
        if (!config.subdomain) {
            config.subdomain = defaultSubdomain;
            log.info(`Setting TargetProcess to default TP subdomain, '${config.subdomain}'`);
            this.setTargetprocessConfig(config);
        }

        if (config.subdomain !== defaultSubdomain) {
            log.warn(`twotime is currently configured for non-NewOrbit TP subdomain, '${config.subdomain}'`);
        }

        return config;
    }
}
