<script setup lang="ts">
// Campaign journal and wiki: quests, places, NPCs, factions, session reports, with `[[Title]]` links,
// in-game date and next session. Public entries are read by everyone; secret ones stay in a DM-only DataBlock.
import { splitLinks } from "@senechal/character";
import { computed, ref } from "vue";

import { useApi } from "../state";

import { type JournalCategory, type JournalEntry, journal, newId, secretJournal } from "./blocks";
import { closeTool } from "./tools";

const game = useApi();
const Modal = game.components.Modal;
const isDm = computed(() => game.systemsState.game.reactive.isDm);

const CATEGORIES: { id: JournalCategory; label: string }[] = [
    { id: "quete", label: "Quêtes" },
    { id: "lieu", label: "Lieux" },
    { id: "pnj", label: "PNJ" },
    { id: "faction", label: "Factions" },
    { id: "seance", label: "Séances" },
    { id: "autre", label: "Divers" },
];
const STATUS = { active: "en cours", done: "terminée", failed: "échouée" };

interface Listed extends JournalEntry {
    secret: boolean;
}

const all = computed<Listed[]>(() => [
    ...journal.data.value.entries.map((entry) => ({ ...entry, secret: false })),
    ...(isDm.value ? secretJournal.data.value.entries.map((entry) => ({ ...entry, secret: true })) : []),
]);
const category = ref<JournalCategory | "all">("all");
const search = ref("");
const listed = computed(() => {
    const needle = search.value.trim().toLowerCase();
    return all.value
        .filter((entry) => category.value === "all" || entry.category === category.value)
        .filter((entry) => needle === "" || `${entry.title} ${entry.text}`.toLowerCase().includes(needle))
        .sort((a, b) => b.updatedAt - a.updatedAt);
});
const openedId = ref<string | null>(null);
const opened = computed(() => all.value.find((entry) => entry.id === openedId.value) ?? null);

function follow(title: string): void {
    const target = all.value.find((entry) => entry.title.toLowerCase() === title.toLowerCase());
    if (target) openedId.value = target.id;
}

function exists(title: string): boolean {
    return all.value.some((entry) => entry.title.toLowerCase() === title.toLowerCase());
}

// Editing (DM)
const editing = ref<Listed | null>(null);

function create(): void {
    editing.value = {
        id: newId("journal"),
        title: "",
        category: category.value === "all" ? "quete" : category.value,
        text: "",
        status: "active",
        updatedAt: Date.now(),
        secret: false,
    };
}

function edit(entry: Listed): void {
    editing.value = { ...entry };
}

function save(): void {
    const entry = editing.value;
    if (entry === null || entry.title.trim() === "") return;
    const { secret, ...stored } = { ...entry, updatedAt: Date.now() };
    if (stored.category !== "quete") delete stored.status;
    const drop = (data: { entries: JournalEntry[] }) => {
        data.entries = data.entries.filter((existing) => existing.id !== stored.id);
    };
    // An entry lives in one DataBlock only: moving it removes it from the other.
    if (secret) {
        journal.write(drop);
        secretJournal.write((data) => {
            drop(data);
            data.entries.push(stored);
        });
    } else {
        secretJournal.write(drop);
        journal.write((data) => {
            drop(data);
            data.entries.push(stored);
        });
    }
    openedId.value = stored.id;
    editing.value = null;
}

function remove(entry: Listed): void {
    const drop = (data: { entries: JournalEntry[] }) => {
        data.entries = data.entries.filter((existing) => existing.id !== entry.id);
    };
    if (entry.secret) secretJournal.write(drop);
    else journal.write(drop);
    openedId.value = null;
}

let timer: ReturnType<typeof setTimeout> | undefined;
function setField(field: "calendar" | "nextSession", value: string): void {
    clearTimeout(timer);
    timer = setTimeout(() => {
        journal.write((data) => {
            data[field] = value;
        });
    }, 500);
}

const nextSession = computed(() => {
    const value = journal.data.value.nextSession;
    if (value === "") return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? value
        : date.toLocaleString("fr-FR", { dateStyle: "full", timeStyle: "short" });
});
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-tool-modal" @close="closeTool">
        <template #header="{ dragStart, dragEnd }">
            <div class="tool-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <h2>Journal de campagne</h2>
                <button type="button" class="tool-close" title="Fermer" @click="closeTool">✕</button>
            </div>
        </template>
        <div id="senechal-journal" class="tool-body">
            <div class="row">
                <template v-if="isDm">
                    <label>
                        Date dans le monde
                        <input
                            :value="journal.data.value.calendar"
                            data-field="calendar"
                            @input="setField('calendar', ($event.target as HTMLInputElement).value)"
                        />
                    </label>
                    <label>
                        Prochaine séance
                        <input
                            type="datetime-local"
                            :value="journal.data.value.nextSession"
                            @input="setField('nextSession', ($event.target as HTMLInputElement).value)"
                        />
                    </label>
                </template>
                <template v-else>
                    <span v-if="journal.data.value.calendar" data-testid="journal-calendar"
                        >📅 {{ journal.data.value.calendar }}</span
                    >
                    <span v-if="nextSession">· Prochaine séance : {{ nextSession }}</span>
                </template>
            </div>
            <div class="row">
                <select v-model="category">
                    <option value="all">Tout</option>
                    <option v-for="entry of CATEGORIES" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
                </select>
                <input v-model="search" placeholder="Rechercher…" />
                <span class="spacer" />
                <button v-if="isDm" type="button" data-action="new-entry" @click="create">Nouvelle entrée</button>
            </div>

            <form v-if="editing" class="card" @submit.prevent="save">
                <div class="row">
                    <input v-model="editing.title" placeholder="Titre" required data-field="entry-title" />
                    <select v-model="editing.category">
                        <option v-for="entry of CATEGORIES" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
                    </select>
                    <select v-if="editing.category === 'quete'" v-model="editing.status">
                        <option value="active">en cours</option>
                        <option value="done">terminée</option>
                        <option value="failed">échouée</option>
                    </select>
                    <label
                        ><input v-model="editing.secret" type="checkbox" data-field="entry-secret" /> secret (MJ
                        seul)</label
                    >
                </div>
                <textarea
                    v-model="editing.text"
                    rows="8"
                    placeholder="Texte ; [[Titre]] pour un lien vers une autre entrée"
                    data-field="entry-text"
                />
                <div class="row">
                    <button type="submit" data-action="save-entry">Enregistrer</button>
                    <button type="button" @click="editing = null">Annuler</button>
                </div>
            </form>

            <div v-else-if="opened" class="card" data-testid="journal-entry">
                <h3>
                    {{ opened.title }}
                    <small v-if="opened.status" class="muted">({{ STATUS[opened.status] }})</small>
                    <small v-if="opened.secret" class="muted">· secret</small>
                </h3>
                <p v-for="(paragraph, index) of opened.text.split(/\n{2,}/)" :key="index" class="journal-text">
                    <template v-for="(part, position) of splitLinks(paragraph)" :key="position">
                        <span v-if="part.kind === 'text'">{{ part.text }}</span>
                        <a
                            v-else-if="exists(part.title)"
                            href="#"
                            :data-link="part.title"
                            @click.prevent="follow(part.title)"
                            >{{ part.title }}</a
                        >
                        <span v-else class="muted">{{ part.title }}</span>
                    </template>
                </p>
                <div class="row">
                    <button type="button" @click="openedId = null">Retour à la liste</button>
                    <template v-if="isDm">
                        <button type="button" @click="edit(opened)">Modifier</button>
                        <button type="button" @click="remove(opened)">Supprimer</button>
                    </template>
                </div>
            </div>

            <table v-else>
                <tr v-for="entry of listed" :key="entry.id" :data-entry="entry.title">
                    <td>
                        <a href="#" @click.prevent="openedId = entry.id">{{ entry.title }}</a>
                        <small v-if="entry.secret" class="muted"> · secret</small>
                    </td>
                    <td class="muted">{{ CATEGORIES.find((item) => item.id === entry.category)?.label }}</td>
                    <td class="muted">{{ entry.status ? STATUS[entry.status] : "" }}</td>
                </tr>
                <tr v-if="listed.length === 0">
                    <td class="muted">Aucune entrée.</td>
                </tr>
            </table>
        </div>
    </component>
</template>

<style>
.senechal-tool-modal .journal-text {
    white-space: pre-wrap;
}
</style>
