import type { ModEvents } from "@planarally/mod-api";
import { type Component, computed, watch } from "vue";

import CombatPanel from "./combat/CombatPanel.vue";
import { closeCompanion, companion, openCompanion } from "./combat/companion";
import CompanionSheet from "./combat/CompanionSheet.vue";
import { forgetCombatants, linkCreature, panelOpen, startDmAutomation } from "./combat/gm";
import { pendingRolls, watchOwnership } from "./combat/prompt";
import RollPrompt from "./combat/RollPrompt.vue";
import { disposeCombatBlock, initCombatBlock } from "./combat/store";
import { content } from "./content";
import AmbienceTool from "./gm/AmbienceTool.vue";
import { watchAmbience } from "./gm/audio";
import { ALL_BLOCKS } from "./gm/blocks";
import ContentEditor from "./gm/ContentEditor.vue";
import DocumentsTool from "./gm/DocumentsTool.vue";
import EncounterTool from "./gm/EncounterTool.vue";
import { watchHandouts } from "./gm/handouts";
import JournalTool from "./gm/JournalTool.vue";
import { addToParty, watchMembers } from "./gm/members";
import PartyTool from "./gm/PartyTool.vue";
import ScreenTool from "./gm/ScreenTool.vue";
import TablesTool from "./gm/TablesTool.vue";
import { type ToolId, activeTool, closeTool, openTool } from "./gm/tools";
import SheetModal from "./SheetModal.vue";
import { TAG, api, closeSheet, opened, openNewSheet, openOwnSheet, openSheet } from "./state";

const TOOLS: { id: ToolId; title: string; component: Component; dmOnly: boolean }[] = [
    { id: "screen", title: "Écran du MJ", component: ScreenTool, dmOnly: true },
    { id: "content", title: "Contenu maison", component: ContentEditor, dmOnly: true },
    { id: "encounter", title: "Rencontres", component: EncounterTool, dmOnly: true },
    { id: "tables", title: "Tables aléatoires", component: TablesTool, dmOnly: true },
    { id: "party", title: "Groupe", component: PartyTool, dmOnly: true },
    { id: "journal", title: "Journal", component: JournalTool, dmOnly: false },
    { id: "documents", title: "Documents", component: DocumentsTool, dmOnly: false },
    { id: "ambience", title: "Ambiance", component: AmbienceTool, dmOnly: false },
];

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
    // Campaign data first: sheets and creatures need the homebrew content.
    await Promise.all([content.init(isDm), ...ALL_BLOCKS.map((block) => block.init(isDm))]);
    stops.push(watchAmbience(), watchHandouts(isDm));
    if (isDm) stops.push(watchMembers());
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
                    { title: "Compagnon du joueur…", action: () => linkCreature(global, true) },
                    {
                        title: "Ajouter au groupe",
                        action: () => {
                            addToParty(global, game.systemsState.properties.readonly.data.get(shape)?.name ?? "?");
                            return Promise.resolve(true);
                        },
                    },
                    { title: "Panneau de combat", action: () => Promise.resolve(openCombat()) },
                );
            } else entries.push({ title: "Fiche de compagnon", action: () => openCompanion(global) });
            return entries;
        });
        game.ui.modals.add({ component: SheetModal, condition: computed(() => opened.value !== null) });
        game.ui.modals.add({ component: CombatPanel, condition: computed(() => panelOpen.value && isDm.value) });
        game.ui.modals.add({
            component: RollPrompt,
            condition: computed(() => !isDm.value && pendingRolls.value.length > 0),
        });
        game.ui.modals.add({ component: CompanionSheet, condition: computed(() => companion.value !== null) });
        stops.push(
            game.ui.menu.registerButton({
                id: "senechal-character",
                title: "Mon personnage",
                action: () => void openOwnSheet(),
                playerOnly: true,
            }),
            game.ui.menu.registerButton({
                id: "senechal-new-character",
                title: "Nouveau personnage",
                action: () => void openNewSheet(),
                dmOnly: true,
            }),
        );
        for (const tool of TOOLS) {
            game.ui.modals.add({
                component: tool.component,
                condition: computed(() => activeTool.value === tool.id && (!tool.dmOnly || isDm.value)),
            });
            stops.push(
                game.ui.menu.registerButton({
                    id: `senechal-${tool.id}`,
                    title: tool.title,
                    action: () => openTool(tool.id),
                    dmOnly: tool.dmOnly,
                }),
            );
        }
        game.provideApi({ openSheet, openCombat, openTool });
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
        content.dispose();
        for (const block of ALL_BLOCKS) block.dispose();
        closeTool();
        closeCompanion();
        forgetCombatants();
        panelOpen.value = false;
        api.value = undefined;
        delete document.documentElement.dataset.senechalSheet;
        delete document.documentElement.dataset.senechalCombat;
    },
};
