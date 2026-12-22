<script setup lang="ts">
// Wild Shape (druid) and Polymorph: the character takes a beast's shape; the sheet then uses the beast's
// physical abilities, AC, speed and attacks, and the temporary hit points of the transformation.
import { allMonsters, leaveShape, takeShape, wildShapeLimits, wildShapeOptions } from "@senechal/character";
import type { Monster } from "@senechal/srd-data";
import { computed, ref } from "vue";

import { contentVersion } from "../contentVersion";
import { character, update } from "../state";

const kind = ref<"wild" | "polymorph">("wild");
const choice = ref("");

const druidLevel = computed(() => character.value?.build.classes.find((entry) => entry.id === "druid")?.level ?? 0);
const limits = computed(() => wildShapeLimits(druidLevel.value));
const options = computed<Monster[]>(() => {
    void contentVersion.value;
    const monsters = allMonsters();
    const list =
        kind.value === "wild"
            ? wildShapeOptions(monsters, druidLevel.value)
            : monsters.filter((monster) => monster.type === "beast");
    return [...list].sort((a, b) => label(a).localeCompare(label(b), "fr"));
});
const shape = computed(() => character.value?.play.shape ?? null);

function label(monster: Monster): string {
    return `${monster.name.fr ?? monster.name.en ?? monster.id} (FP ${monster.cr})`;
}

function transform(): void {
    const beast = options.value.find((monster) => monster.id === choice.value);
    if (beast === undefined) return;
    update((draft) => takeShape(draft, beast, kind.value));
}

function revert(): void {
    update((draft) => leaveShape(draft));
}
</script>

<template>
    <div class="shape-change" data-testid="shape-change">
        <h3>Forme animale</h3>
        <p v-if="shape" class="shape-banner" data-testid="shape-banner">
            {{ shape.kind === "wild" ? "Forme sauvage" : "Métamorphose" }} : {{ shape.name }}
            <button type="button" data-action="leave-shape" @click="revert">Reprendre forme normale</button>
        </p>
        <div v-else class="row">
            <select v-model="kind" data-field="shape-kind">
                <option value="wild" :disabled="limits === null">Forme sauvage</option>
                <option value="polymorph">Métamorphose (sort)</option>
            </select>
            <select v-model="choice" data-field="shape-beast">
                <option value="" disabled>Choisir une bête…</option>
                <option v-for="monster of options" :key="monster.id" :value="monster.id">{{ label(monster) }}</option>
            </select>
            <button type="button" data-action="take-shape" :disabled="choice === ''" @click="transform">
                Se transformer
            </button>
        </div>
        <p v-if="!shape && kind === 'wild' && limits" class="muted">
            Niveau de druide {{ druidLevel }} : FP {{ limits.cr }} maximum{{ limits.fly ? "" : ", sans vol" }}.
        </p>
    </div>
</template>

<style scoped>
.shape-change {
    margin-top: 1rem;
}
.shape-banner {
    padding: 0.4rem 0.6rem;
    border-radius: 4px;
    background: #e6f2e6;
}
.row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
}
</style>
