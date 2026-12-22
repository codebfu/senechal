<script setup lang="ts">
// Encounter builder (2024 rules): XP budget of the party for each difficulty, creatures from the SRD or homebrew,
// saved encounters. The DM then places the tokens and links them (right click → « Lier à une créature »).
import { allMonsters, monsterData, rateGroups } from "@senechal/character";
import { label } from "@senechal/srd-data";
import { computed, onMounted, reactive, ref } from "vue";

import { contentVersion } from "../contentVersion";
import { useApi } from "../state";

import { encounters, newId } from "./blocks";
import { members, refreshMembers } from "./members";
import { closeTool } from "./tools";

const Modal = useApi().components.Modal;
onMounted(() => void refreshMembers());

const DIFFICULTY = {
    trivial: "triviale",
    low: "faible",
    moderate: "modérée",
    high: "élevée",
    beyond: "au-delà d'élevée",
};

// Party levels: the party's sheets, or typed in
const manualLevels = ref("");
const levels = computed<number[]>(() => {
    const typed = manualLevels.value
        .split(/[\s,;]+/)
        .map(Number)
        .filter((level) => Number.isInteger(level) && level >= 1 && level <= 20);
    if (typed.length > 0) return typed;
    return members.value.flatMap((member) => (member.evaluated === null ? [] : [member.evaluated.sheet.level]));
});

const draft = reactive({ id: "", name: "Nouvelle rencontre", groups: [] as { monster: string; count: number }[] });
const query = ref("");
const suggestions = computed(() => {
    void contentVersion.value;
    const needle = query.value.trim().toLowerCase();
    if (needle.length < 2) return [];
    return allMonsters()
        .filter((monster) => label(monster.name).toLowerCase().includes(needle))
        .slice(0, 10);
});

const groups = computed(() => {
    void contentVersion.value;
    return draft.groups.flatMap((group) => {
        const monster = monsterData(group.monster);
        return monster === undefined ? [] : [{ ...group, data: monster }];
    });
});
const rating = computed(() =>
    rateGroups(
        levels.value,
        groups.value.map((group) => ({ monster: group.data, count: group.count })),
    ),
);

function add(id: string): void {
    const existing = draft.groups.find((group) => group.monster === id);
    if (existing) existing.count += 1;
    else draft.groups.push({ monster: id, count: 1 });
    query.value = "";
}

function save(): void {
    const id = draft.id || newId("rencontre");
    draft.id = id;
    const entry = { id, name: draft.name, groups: draft.groups.map((group) => ({ ...group })) };
    encounters.write((data) => {
        const index = data.encounters.findIndex((existing) => existing.id === id);
        if (index === -1) data.encounters.push(entry);
        else data.encounters[index] = entry;
    });
}

function load(id: string): void {
    const entry = encounters.data.value.encounters.find((existing) => existing.id === id);
    if (entry === undefined) return;
    draft.id = entry.id;
    draft.name = entry.name;
    draft.groups = entry.groups.map((group) => ({ ...group }));
}

function fresh(): void {
    draft.id = "";
    draft.name = "Nouvelle rencontre";
    draft.groups = [];
}

function remove(id: string): void {
    encounters.write((data) => {
        data.encounters = data.encounters.filter((existing) => existing.id !== id);
    });
    if (draft.id === id) fresh();
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-tool-modal" @close="closeTool">
        <template #header="{ dragStart, dragEnd }">
            <div class="tool-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <h2>Rencontres</h2>
                <button type="button" class="tool-close" title="Fermer" @click="closeTool">✕</button>
            </div>
        </template>
        <div id="senechal-encounter" class="tool-body">
            <div class="row">
                <span>Niveaux du groupe : {{ levels.length > 0 ? levels.join(", ") : "aucun" }}</span>
                <input v-model="manualLevels" placeholder="ou saisir : 3, 3, 4, 5" data-field="levels" />
            </div>
            <div class="row">
                <span
                    >Budget : faible {{ rating.budgets.low }} PX · modérée {{ rating.budgets.moderate }} PX · élevée
                    {{ rating.budgets.high }} PX</span
                >
            </div>

            <div class="card">
                <div class="row">
                    <input v-model="draft.name" data-field="encounter-name" />
                    <input v-model="query" placeholder="Ajouter une créature…" data-field="encounter-monster" />
                </div>
                <div v-if="suggestions.length > 0" class="row">
                    <button v-for="monster of suggestions" :key="monster.id" type="button" @click="add(monster.id)">
                        {{ label(monster.name) }} (FP {{ monster.cr }}, {{ monster.xp ?? "?" }} PX)
                    </button>
                </div>
                <table>
                    <tr v-for="(group, index) of groups" :key="group.monster">
                        <td>
                            <input v-model.number="draft.groups[index]!.count" type="number" min="0" class="short" />
                        </td>
                        <td>{{ label(group.data.name) }}</td>
                        <td>FP {{ group.data.cr }}</td>
                        <td>CA {{ group.data.ac }}, {{ group.data.hp }} PV</td>
                        <td>{{ (group.data.xp ?? 0) * group.count }} PX</td>
                        <td><button type="button" @click="draft.groups.splice(index, 1)">✕</button></td>
                    </tr>
                </table>
                <p data-testid="encounter-rating">
                    Total : <strong>{{ rating.xp }} PX</strong>, difficulté
                    <strong>{{ DIFFICULTY[rating.difficulty] }}</strong>
                </p>
                <div class="row">
                    <button type="button" data-action="save-encounter" @click="save">Enregistrer</button>
                    <button type="button" @click="fresh">Nouvelle</button>
                </div>
            </div>

            <h3>Rencontres enregistrées</h3>
            <table>
                <tr v-for="entry of encounters.data.value.encounters" :key="entry.id">
                    <td>{{ entry.name }}</td>
                    <td class="muted">
                        {{
                            entry.groups
                                .map((group) => `${group.count} × ${label(monsterData(group.monster)?.name)}`)
                                .join(", ")
                        }}
                    </td>
                    <td>
                        <button type="button" @click="load(entry.id)">Ouvrir</button>
                        <button type="button" @click="remove(entry.id)">Supprimer</button>
                    </td>
                </tr>
            </table>
            <p class="muted">
                Pour jouer la rencontre : poser les tokens, puis clic droit → « Lier à une créature du SRD… » et «
                Ajouter à l'initiative ».
            </p>
        </div>
    </component>
</template>
