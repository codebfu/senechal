import type { ModEvents } from "@planarally/mod-api";

import { TAG, compendiumEntries, compendiumViews } from "./entries";

let unregister: (() => void) | undefined;

export const events: ModEvents = {
    initGame(api) {
        unregister?.();
        unregister = api.compendium.register(compendiumEntries(), { name: "SRD 5.2.1", views: compendiumViews });
        document.documentElement.dataset.senechalSrd = "charge";
        console.info(`[${TAG}] compendium chargé`);
    },
    dispose() {
        unregister?.();
        unregister = undefined;
        delete document.documentElement.dataset.senechalSrd;
    },
};
