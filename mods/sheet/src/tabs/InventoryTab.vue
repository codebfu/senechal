<script setup lang="ts">
import { type Coin, allEquipment, equipmentData } from "@senechal/character";
import { srd } from "@senechal/srd-data";
import { computed, ref } from "vue";

import { contentVersion } from "../contentVersion";
import { character, update } from "../state";

const MAX_ATTUNED = 3;
const coins: { id: Coin; label: string }[] = [
    { id: "pp", label: "pp" },
    { id: "gp", label: "po" },
    { id: "ep", label: "pe" },
    { id: "sp", label: "pa" },
    { id: "cp", label: "pc" },
];

const build = computed(() => character.value!.build);
const query = ref("");
const custom = ref("");

const catalog = computed(() => {
    void contentVersion.value;
    return [
        ...allEquipment().map((item) => ({
            id: item.id,
            name: item.name.fr ?? item.id,
            kind: item.id.startsWith("hb-") ? "Contenu maison" : "Équipement",
            weight: item.weight,
        })),
        ...srd.magicItems.map((item) => ({
            id: item.id,
            name: item.name.fr ?? item.id,
            kind: "Objet magique",
            weight: null,
        })),
    ];
});
const weights = { get: (id: string) => equipmentData(id)?.weight ?? undefined };

const suggestions = computed(() => {
    const needle = query.value.trim().toLowerCase();
    if (needle.length < 2) return [];
    return catalog.value.filter((item) => item.name.toLowerCase().includes(needle)).slice(0, 8);
});

const attuned = computed(() => build.value.inventory.filter((item) => item.attuned).length);
// 5e-database donne le poids en livres ; le SRD français compte 0,5 kg par livre.
const totalWeight = computed(
    () => build.value.inventory.reduce((sum, item) => sum + (weights.get(item.srd ?? "") ?? 0) * item.quantity, 0) / 2,
);

function newId(): string {
    return `item-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function add(entry: { id: string; name: string } | null): void {
    const name = entry?.name ?? custom.value.trim();
    if (!name) return;
    update((draft) => {
        draft.build.inventory.push({ id: newId(), name, srd: entry?.id, quantity: 1 });
    });
    query.value = "";
    custom.value = "";
}

function setQuantity(id: string, value: number): void {
    update((draft) => {
        const item = draft.build.inventory.find((entry) => entry.id === id);
        if (item) item.quantity = Math.max(0, value);
    });
}

function toggle(id: string, key: "equipped" | "attuned"): void {
    update((draft) => {
        const item = draft.build.inventory.find((entry) => entry.id === id);
        if (!item) return;
        if (
            key === "attuned" &&
            !item.attuned &&
            draft.build.inventory.filter((entry) => entry.attuned).length >= MAX_ATTUNED
        )
            return;
        item[key] = !item[key];
    });
}

function remove(id: string): void {
    update((draft) => {
        draft.build.inventory = draft.build.inventory.filter((entry) => entry.id !== id);
    });
}

function setCoin(coin: Coin, value: number): void {
    update((draft) => {
        draft.build.currency[coin] = Math.max(0, Math.floor(value));
    });
}
</script>

<template>
    <div class="inventory-tab">
        <div class="row">
            <label v-for="coin of coins" :key="coin.id">
                {{ coin.label }}
                <input
                    type="number"
                    min="0"
                    style="width: 5rem"
                    :value="build.currency[coin.id]"
                    :data-coin="coin.id"
                    @change="setCoin(coin.id, Number(($event.target as HTMLInputElement).value))"
                />
            </label>
        </div>
        <div class="row">
            <input v-model="query" type="search" placeholder="Ajouter un objet du SRD…" data-testid="item-search" />
            <button v-for="entry of suggestions" :key="entry.kind + entry.id" type="button" @click="add(entry)">
                {{ entry.name }}
            </button>
        </div>
        <div class="row">
            <input v-model="custom" type="text" placeholder="Objet maison" />
            <button type="button" @click="add(null)">Ajouter</button>
        </div>
        <table>
            <thead>
                <tr>
                    <th>Objet</th>
                    <th>Quantité</th>
                    <th>Équipé</th>
                    <th>Harmonisé ({{ attuned }}/{{ MAX_ATTUNED }})</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>
                <tr
                    v-for="item of build.inventory"
                    :key="item.id"
                    :class="{ 'disabled-entry': item.disabled }"
                    :data-item="item.name"
                >
                    <td>
                        {{ item.name }}
                        <small v-if="!item.srd" class="muted">(à compléter)</small>
                        <small v-if="item.notes" class="muted"> — {{ item.notes }}</small>
                    </td>
                    <td>
                        <input
                            type="number"
                            min="0"
                            style="width: 4rem"
                            :value="item.quantity"
                            @change="setQuantity(item.id, Number(($event.target as HTMLInputElement).value))"
                        />
                    </td>
                    <td><input type="checkbox" :checked="item.equipped" @change="toggle(item.id, 'equipped')" /></td>
                    <td>
                        <input
                            type="checkbox"
                            :checked="item.attuned"
                            :disabled="!item.attuned && attuned >= MAX_ATTUNED"
                            @change="toggle(item.id, 'attuned')"
                        />
                    </td>
                    <td><button type="button" title="Retirer" @click="remove(item.id)">✕</button></td>
                </tr>
            </tbody>
        </table>
        <p class="muted">Poids total : {{ String(totalWeight).replace(".", ",") }} kg</p>
    </div>
</template>
