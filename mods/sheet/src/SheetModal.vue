<script setup lang="ts">
import { computed, nextTick, ref } from "vue";

import { className } from "./labels";
import PageCore from "./pages/PageCore.vue";
import PagePlay from "./pages/PagePlay.vue";
import PageSpells from "./pages/PageSpells.vue";
import { closeSheet, character, evaluated, useApi } from "./state";
import AideddTab from "./tabs/AideddTab.vue";

import "./sheet.clair.css";
import BuildTab from "./tabs/BuildTab.vue";

const Modal = useApi().components.Modal;

// The sheet is one paper document laid out like the official 2024 character sheet; the navigation scrolls to its
// parts. Building the character and the AideDD import are panels shown instead of the document.
const anchors = [
    { id: "main", label: "Fiche", target: "sheet-page-core" },
    { id: "spells", label: "Sorts", target: "sheet-page-spells" },
    { id: "inventory", label: "Équipement", target: "sheet-inventory" },
    { id: "notes", label: "Personnalité", target: "sheet-notes" },
    { id: "effects", label: "États et effets", target: "sheet-page-play" },
] as const;
const panels = [
    { id: "build", label: "Construction", component: BuildTab },
    { id: "aidedd", label: "AideDD", component: AideddTab },
] as const;
type PanelId = (typeof panels)[number]["id"];

const panel = ref<PanelId | null>(character.value?.build.classes.length === 0 ? "build" : null);
const current = ref<string>(panel.value ?? "main");
const panelComponent = computed(() => panels.find((entry) => entry.id === panel.value)?.component ?? null);
const body = ref<HTMLElement | null>(null);

async function goTo(id: (typeof anchors)[number]["id"], target: string): Promise<void> {
    panel.value = null;
    current.value = id;
    await nextTick();
    const element = document.getElementById(target);
    if (body.value && element) body.value.scrollTop = element.offsetTop - body.value.offsetTop;
}

function openPanel(id: PanelId): void {
    panel.value = id;
    current.value = id;
}

const subtitle = computed(() => {
    const build = character.value?.build;
    if (!build || build.classes.length === 0) return "Personnage à créer (Construction)";
    const classes = build.classes.map((entry) => `${className(entry.id)} ${entry.level}`).join(" / ");
    return [classes, build.species?.name, build.background?.name].filter(Boolean).join(" · ");
});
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
                    v-for="entry of anchors"
                    :key="entry.id"
                    type="button"
                    :class="{ active: current === entry.id }"
                    :data-tab="entry.id"
                    @click="goTo(entry.id, entry.target)"
                >
                    {{ entry.label }}
                </button>
                <span class="spacer"></span>
                <button
                    v-for="entry of panels"
                    :key="entry.id"
                    type="button"
                    class="panel-button"
                    :class="{ active: current === entry.id }"
                    :data-tab="entry.id"
                    @click="openPanel(entry.id)"
                >
                    {{ entry.label }}
                </button>
            </nav>
            <section ref="body" class="sheet-body">
                <div v-if="panelComponent" class="sheet-panel">
                    <button
                        type="button"
                        class="back"
                        data-action="back-to-sheet"
                        @click="goTo('main', 'sheet-page-core')"
                    >
                        ← Retour à la fiche
                    </button>
                    <component :is="panelComponent" />
                </div>
                <div v-else class="paper">
                    <PageCore id="sheet-page-core" />
                    <PageSpells id="sheet-page-spells" />
                    <PagePlay id="sheet-page-play" />
                </div>
            </section>
        </div>
    </component>
</template>
