<script setup lang="ts">
import { computed, ref } from "vue";

import { className } from "./labels";
import { closeSheet, character, evaluated, useApi } from "./state";
import AideddTab from "./tabs/AideddTab.vue";
import BuildTab from "./tabs/BuildTab.vue";
import EffectsTab from "./tabs/EffectsTab.vue";
import InventoryTab from "./tabs/InventoryTab.vue";
import MainTab from "./tabs/MainTab.vue";
import NotesTab from "./tabs/NotesTab.vue";
import SpellsTab from "./tabs/SpellsTab.vue";

const Modal = useApi().components.Modal;

const tabs = [
    { id: "main", label: "Fiche", component: MainTab },
    { id: "spells", label: "Sorts", component: SpellsTab },
    { id: "inventory", label: "Inventaire", component: InventoryTab },
    { id: "effects", label: "Effets", component: EffectsTab },
    { id: "build", label: "Construction", component: BuildTab },
    { id: "notes", label: "Notes", component: NotesTab },
    { id: "aidedd", label: "AideDD", component: AideddTab },
] as const;

const tab = ref<(typeof tabs)[number]["id"]>(
    character.value?.build.classes.length === 0 ? "build" : "main",
);
const active = computed(() => tabs.find((entry) => entry.id === tab.value)!.component);
const subtitle = computed(() => {
    const build = character.value?.build;
    if (!build || build.classes.length === 0) return "Personnage à créer (onglet Construction)";
    const classes = build.classes.map((entry) => `${evaluatedName(entry.id)} ${entry.level}`).join(" / ");
    return [classes, build.species?.name, build.background?.name].filter(Boolean).join(" · ");
});

function evaluatedName(classId: string): string {
    return className(classId);
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-sheet-modal" @close="closeSheet">
        <template #header="{ dragStart, dragEnd }">
            <div class="sheet-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <div>
                    <h2>{{ character?.build.name || "Personnage" }}</h2>
                    <small
                        >{{ subtitle
                        }}<template v-if="evaluated"> · niveau {{ evaluated.sheet.level }}</template></small
                    >
                </div>
                <button type="button" class="sheet-close" title="Fermer" @click="closeSheet">✕</button>
            </div>
        </template>
        <div v-if="character && evaluated" id="senechal-sheet" class="sheet">
            <nav class="sheet-tabs">
                <button
                    v-for="entry of tabs"
                    :key="entry.id"
                    type="button"
                    :class="{ active: tab === entry.id }"
                    :data-tab="entry.id"
                    @click="tab = entry.id"
                >
                    {{ entry.label }}
                </button>
            </nav>
            <section class="sheet-body">
                <component :is="active" />
            </section>
        </div>
    </component>
</template>

<style>
.senechal-sheet-modal {
    width: min(960px, 96vw);
    max-height: 92vh;
    display: flex;
    flex-direction: column;
}

.senechal-sheet-modal .sheet-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding: 0.75rem 1rem 0.25rem;
    cursor: move;
}

.senechal-sheet-modal h2 {
    margin: 0;
}

.senechal-sheet-modal .sheet-close {
    border: none;
    background: none;
    font-size: 1.2rem;
    cursor: pointer;
}

.senechal-sheet-modal .sheet {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 0 1rem 1rem;
    overflow: hidden;
}

.senechal-sheet-modal .sheet-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    border-bottom: 1px solid #ccc;
    margin-bottom: 0.75rem;
}

.senechal-sheet-modal .sheet-tabs button {
    border: none;
    background: none;
    padding: 0.4rem 0.75rem;
    cursor: pointer;
    border-bottom: 3px solid transparent;
}

.senechal-sheet-modal .sheet-tabs button.active {
    border-bottom-color: #82c8a0;
    font-weight: bold;
}

.senechal-sheet-modal .sheet-body {
    overflow-y: auto;
    max-height: calc(92vh - 9rem);
}

.senechal-sheet-modal .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr));
    gap: 0.5rem;
}

.senechal-sheet-modal .box {
    border: 1px solid #ccc;
    border-radius: 0.4rem;
    padding: 0.4rem 0.6rem;
}

.senechal-sheet-modal .box h4 {
    margin: 0 0 0.25rem;
    font-size: 0.8rem;
    text-transform: uppercase;
    color: #666;
}

.senechal-sheet-modal .big {
    font-size: 1.5rem;
    font-weight: bold;
}

.senechal-sheet-modal .roll {
    border: 1px solid #82c8a0;
    background: #eef8f2;
    border-radius: 0.3rem;
    cursor: pointer;
    padding: 0.1rem 0.4rem;
}

.senechal-sheet-modal .roll:hover {
    background: #d4efdf;
}

.senechal-sheet-modal table {
    width: 100%;
    border-collapse: collapse;
}

.senechal-sheet-modal td,
.senechal-sheet-modal th {
    text-align: left;
    padding: 0.2rem 0.3rem;
    border-bottom: 1px solid #eee;
}

.senechal-sheet-modal .muted {
    color: #888;
}

.senechal-sheet-modal .disabled-entry {
    text-decoration: line-through;
    color: #999;
}

.senechal-sheet-modal .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin: 0.4rem 0;
}

.senechal-sheet-modal h3 {
    margin: 0.8rem 0 0.4rem;
}

.senechal-sheet-modal .error {
    color: #b00020;
}
</style>
