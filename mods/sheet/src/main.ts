import type { ModEvents } from "@planarally/mod-api";
import { computed, watch } from "vue";

import CombatPanel from "./combat/CombatPanel.vue";
import { forgetCombatants, linkCreature, panelOpen, startDmAutomation } from "./combat/gm";
import { pendingRolls, watchOwnership } from "./combat/prompt";
import RollPrompt from "./combat/RollPrompt.vue";
import { disposeCombatBlock, initCombatBlock } from "./combat/store";
import SheetModal from "./SheetModal.vue";
import { TAG, api, closeSheet, opened, openSheet } from "./state";

let combatStarted = false;
const stops: (() => void)[] = [];

function openCombat(): boolean {
    panelOpen.value = true;
    return true;
}

async function startCombat(): Promise<void> {
    const game = api.value;
    if (game === undefined || combatStarted) return;
    combatStarted = true;
    const isDm = game.systemsState.game.reactive.isDm;
    await initCombatBlock(isDm);
    if (isDm) {
        stops.push(startDmAutomation());
        // The panel opens when the fight starts.
        stops.push(
            watch(
                () => game.systemsState.initiative.reactive.isActive,
                (active) => {
                    if (active) openCombat();
                },
            ),
        );
    } else stops.push(watchOwnership());
    document.documentElement.dataset.senechalCombat = "charge";
}

export const events: ModEvents = {
    initGame(game) {
        api.value = game;
        const isDm = computed(() => game.systemsState.game.reactive.isDm);
        game.ui.characters.registerContextMenuEntry((target) => [
            { title: "Fiche de personnage", action: () => openSheet(target.shape) },
        ]);
        game.ui.shape.registerContextMenuEntry((shape) => {
            const global = game.shapes.getGlobalId(shape);
            if (global === undefined) return [];
            const entries = [{ title: "Fiche de personnage", action: () => openSheet(global) }];
            if (isDm.value) {
                entries.push(
                    { title: "Lier à une créature du SRD…", action: () => linkCreature(global) },
                    { title: "Panneau de combat", action: () => Promise.resolve(openCombat()) },
                );
            }
            return entries;
        });
        game.ui.modals.add({ component: SheetModal, condition: computed(() => opened.value !== null) });
        game.ui.modals.add({ component: CombatPanel, condition: computed(() => panelOpen.value && isDm.value) });
        game.ui.modals.add({
            component: RollPrompt,
            condition: computed(() => !isDm.value && pendingRolls.value.length > 0),
        });
        game.provideApi({ openSheet, openCombat });
        // The fight needs the room to be loaded (and to know whether the user is the DM).
        const ready = computed(
            () => game.systemsState.game.reactive.isConnected && game.systemsState.game.reactive.boardInitialized,
        );
        stops.push(
            watch(
                ready,
                (value) => {
                    if (value) void startCombat();
                },
                { immediate: true },
            ),
        );
        document.documentElement.dataset.senechalSheet = "charge";
        console.info(`[${TAG}] fiche chargée`);
    },
    dispose() {
        for (const stop of stops.splice(0)) stop();
        combatStarted = false;
        closeSheet();
        disposeCombatBlock();
        forgetCombatants();
        panelOpen.value = false;
        api.value = undefined;
        delete document.documentElement.dataset.senechalSheet;
        delete document.documentElement.dataset.senechalCombat;
    },
};
