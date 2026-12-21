import type { ModEvents } from "@planarally/mod-api";
import { computed } from "vue";

import SheetModal from "./SheetModal.vue";
import { TAG, api, closeSheet, opened, openSheet } from "./state";

export const events: ModEvents = {
    initGame(game) {
        api.value = game;
        game.ui.characters.registerContextMenuEntry((target) => [
            { title: "Fiche de personnage", action: () => openSheet(target.shape) },
        ]);
        game.ui.shape.registerContextMenuEntry((shape) => {
            const global = game.shapes.getGlobalId(shape);
            if (global === undefined) return [];
            return [{ title: "Fiche de personnage", action: () => openSheet(global) }];
        });
        game.ui.modals.add({ component: SheetModal, condition: computed(() => opened.value !== null) });
        game.provideApi({ openSheet });
        document.documentElement.dataset.senechalSheet = "charge";
        console.info(`[${TAG}] fiche chargée`);
    },
    dispose() {
        closeSheet();
        api.value = undefined;
        delete document.documentElement.dataset.senechalSheet;
    },
};
