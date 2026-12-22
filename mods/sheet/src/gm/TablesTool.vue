<script setup lang="ts">
// Random tables (encounters, names, loot…): rolled by the server, result shown to the DM and sent to the chat
// on demand.
import { type RandomTable, tableFromLines, tableResult, uncovered } from "@senechal/character";
import { computed, ref } from "vue";

import { useApi } from "../state";

import { newId, tables } from "./blocks";
import { closeTool } from "./tools";

const game = useApi();
const Modal = game.components.Modal;
const selected = ref<string | null>(null);
const table = computed(() => tables.data.value.tables.find((entry) => entry.id === selected.value) ?? null);
const result = ref<{ total: number; text: string } | null>(null);
const error = ref("");

// Editing as text: « min-max texte » or one entry per line
const editing = ref<{ id: string; name: string; dice: string; lines: string } | null>(null);

function linesOf(source: RandomTable): string {
    return source.entries
        .map((entry) => `${entry.min === entry.max ? entry.min : `${entry.min}-${entry.max}`} ${entry.text}`)
        .join("\n");
}

function create(): void {
    editing.value = { id: newId("table"), name: "Nouvelle table", dice: "", lines: "" };
}

function edit(source: RandomTable): void {
    editing.value = { id: source.id, name: source.name, dice: source.dice, lines: linesOf(source) };
}

/** Lines starting with « 3 » or « 3-5 » keep their range; otherwise each line covers one value. */
function parse(form: { id: string; name: string; dice: string; lines: string }): RandomTable {
    const lines = form.lines.split("\n").filter((line) => line.trim() !== "");
    const ranged = lines.every((line) => /^\s*\d+(\s*[-–]\s*\d+)?\s+\S/.test(line));
    if (!ranged) {
        const plain = tableFromLines(form.id, form.name, lines);
        return form.dice.trim() === "" ? plain : { ...plain, dice: form.dice.trim() };
    }
    const entries = lines.map((line) => {
        const match = /^\s*(\d+)(?:\s*[-–]\s*(\d+))?\s+(.*)$/.exec(line)!;
        return { min: Number(match[1]), max: Number(match[2] ?? match[1]), text: match[3]!.trim() };
    });
    const highest = Math.max(...entries.map((entry) => entry.max));
    return { id: form.id, name: form.name, dice: form.dice.trim() || `1d${highest}`, entries };
}

const preview = computed(() => (editing.value === null ? null : parse(editing.value)));

function save(): void {
    const next = preview.value;
    if (next === null || next.entries.length === 0) return;
    tables.write((data) => {
        const index = data.tables.findIndex((entry) => entry.id === next.id);
        if (index === -1) data.tables.push(next);
        else data.tables[index] = next;
    });
    selected.value = next.id;
    editing.value = null;
}

function remove(id: string): void {
    tables.write((data) => {
        data.tables = data.tables.filter((entry) => entry.id !== id);
    });
    if (selected.value === id) selected.value = null;
}

async function roll(): Promise<void> {
    const current = table.value;
    if (current === null) return;
    error.value = "";
    try {
        const outcome = await game.dice.roll(current.dice, { label: `Table : ${current.name}`, shareWith: "dm" });
        result.value = { total: outcome.total, text: tableResult(current, outcome.total)?.text ?? "(aucune entrée)" };
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    }
}

function sendToChat(): void {
    if (result.value === null || table.value === null) return;
    const author = game.systems.players.getCurrentPlayer()?.name ?? "MJ";
    game.systems.chat.addMessage(
        newId("table"),
        author,
        [`**${table.value.name}** (${result.value.total}) : ${result.value.text}`],
        true,
    );
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-tool-modal" @close="closeTool">
        <template #header="{ dragStart, dragEnd }">
            <div class="tool-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <h2>Tables aléatoires</h2>
                <button type="button" class="tool-close" title="Fermer" @click="closeTool">✕</button>
            </div>
        </template>
        <div id="senechal-tables" class="tool-body">
            <p v-if="error" class="error">{{ error }}</p>
            <template v-if="editing">
                <div class="row">
                    <label>Nom <input v-model="editing.name" data-field="table-name" /></label>
                    <label>Dés <input v-model="editing.dice" :placeholder="preview?.dice" class="short" /></label>
                </div>
                <label class="block">
                    Entrées : une par ligne, ou « 1-3 Texte » pour une plage
                    <textarea v-model="editing.lines" rows="10" data-field="table-lines" />
                </label>
                <p v-if="preview && uncovered(preview).length > 0" class="error">
                    Totaux sans entrée : {{ uncovered(preview).join(", ") }}
                </p>
                <div class="row">
                    <button type="button" data-action="save-table" @click="save">Enregistrer</button>
                    <button type="button" @click="editing = null">Annuler</button>
                </div>
            </template>
            <template v-else>
                <div class="row">
                    <select v-model="selected" data-field="table">
                        <option :value="null">— choisir une table —</option>
                        <option v-for="entry of tables.data.value.tables" :key="entry.id" :value="entry.id">
                            {{ entry.name }} ({{ entry.dice }})
                        </option>
                    </select>
                    <button type="button" :disabled="!table" data-action="roll-table" @click="roll">Lancer</button>
                    <button type="button" :disabled="!table" @click="edit(table!)">Modifier</button>
                    <button type="button" :disabled="!table" @click="remove(selected!)">Supprimer</button>
                    <span class="spacer" />
                    <button type="button" data-action="new-table" @click="create">Nouvelle table</button>
                </div>
                <div v-if="result" class="card" data-testid="table-result">
                    <strong>{{ result.total }}</strong> : {{ result.text }}
                    <button type="button" data-action="table-chat" @click="sendToChat">Envoyer dans le chat</button>
                </div>
                <table v-if="table">
                    <tr v-for="entry of table.entries" :key="`${entry.min}-${entry.max}`">
                        <td>{{ entry.min === entry.max ? entry.min : `${entry.min}–${entry.max}` }}</td>
                        <td>{{ entry.text }}</td>
                    </tr>
                </table>
            </template>
        </div>
    </component>
</template>
