<script setup lang="ts">
import type { Effect, ModifierOp } from "@senechal/rules-5e";
import { computed, ref } from "vue";

import { abilityList, skillList } from "../labels";
import { character, evaluated, update } from "../state";

const targets = [
    { id: "ac", label: "Classe d'armure" },
    { id: "speed", label: "Vitesse (m)" },
    { id: "hp.max", label: "PV maximum" },
    { id: "d20", label: "Tous les jets d20" },
    { id: "d20.attack", label: "Jets d'attaque" },
    { id: "d20.save", label: "Toutes les sauvegardes" },
    { id: "d20.check", label: "Tous les tests" },
    { id: "d20.check.dex.initiative", label: "Initiative" },
    { id: "spell.dc", label: "DD des sorts" },
    { id: "spell.attack", label: "Attaque des sorts" },
    ...abilityList.map((ability) => ({ id: `ability.${ability.id}`, label: `Valeur de ${ability.name}` })),
    ...abilityList.map((ability) => ({ id: `d20.save.${ability.id}`, label: `Sauvegarde de ${ability.name}` })),
    ...skillList.map((skill) => ({ id: `d20.check.${skill.ability}.${skill.id}`, label: skill.name })),
];
const ops: { id: ModifierOp; label: string }[] = [
    { id: "add", label: "ajoute" },
    { id: "set", label: "fixe à" },
    { id: "atLeast", label: "au moins" },
    { id: "advantage", label: "avantage" },
    { id: "disadvantage", label: "désavantage" },
];
const overridable = [
    { id: "ac", label: "Classe d'armure" },
    { id: "hp.max", label: "PV maximum" },
    { id: "speed", label: "Vitesse (m)" },
    { id: "d20.check.dex.initiative", label: "Initiative" },
    { id: "proficiency", label: "Bonus de maîtrise" },
];

const name = ref("");
const target = ref("ac");
const op = ref<ModifierOp>("add");
const value = ref(1);
const concentration = ref(false);
const build = computed(() => character.value!.build);
const play = computed(() => character.value!.play);
const automatic = computed(() => evaluated.value!.effects.filter((effect) => effect.source === "règles"));

function describe(effect: Effect): string {
    return effect.modifiers
        .map((mod) => {
            const label = targets.find((entry) => entry.id === mod.target)?.label ?? mod.target;
            const verb = ops.find((entry) => entry.id === mod.op)?.label ?? mod.op;
            return `${label} : ${verb}${mod.value !== undefined ? ` ${mod.value === "prof" ? "maîtrise" : mod.value}` : ""}${mod.text ? ` ${mod.text}` : ""}`;
        })
        .join(", ");
}

function addEffect(where: "build" | "play"): void {
    if (!name.value.trim()) return;
    const effect: Effect = {
        id: `effet-${Date.now().toString(36)}`,
        name: name.value.trim(),
        source: where === "build" ? "permanent" : "actif",
        concentration: concentration.value || undefined,
        modifiers: [
            {
                target: target.value,
                op: op.value,
                value: op.value === "advantage" || op.value === "disadvantage" ? undefined : value.value,
            },
        ],
    };
    update((draft) => {
        if (where === "build") draft.build.customEffects.push(effect);
        else draft.play.activeEffects.push(effect);
    });
    name.value = "";
}

function toggle(where: "build" | "play", id: string): void {
    update((draft) => {
        const list = where === "build" ? draft.build.customEffects : draft.play.activeEffects;
        const effect = list.find((entry) => entry.id === id);
        if (effect) effect.disabled = !effect.disabled;
    });
}

function remove(where: "build" | "play", id: string): void {
    update((draft) => {
        if (where === "build") draft.build.customEffects = draft.build.customEffects.filter((entry) => entry.id !== id);
        else draft.play.activeEffects = draft.play.activeEffects.filter((entry) => entry.id !== id);
    });
}

function setOverride(id: string, raw: string): void {
    update((draft) => {
        if (raw === "") delete draft.build.overrides[id];
        else draft.build.overrides[id] = Number(raw.replace(",", "."));
    });
}
</script>

<template>
    <div class="effects-tab">
        <h3>Ajouter un effet</h3>
        <div class="row">
            <input
                v-model="name"
                type="text"
                placeholder="Nom (ex. Bénédiction, Anneau de protection)"
                data-testid="effect-name"
            />
            <select v-model="target" data-testid="effect-target">
                <option v-for="entry of targets" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
            </select>
            <select v-model="op">
                <option v-for="entry of ops" :key="entry.id" :value="entry.id">{{ entry.label }}</option>
            </select>
            <input
                v-if="op !== 'advantage' && op !== 'disadvantage'"
                v-model.number="value"
                type="number"
                style="width: 4rem"
            />
            <label><input v-model="concentration" type="checkbox" /> concentration</label>
            <button type="button" @click="addEffect('play')">Effet actif</button>
            <button type="button" @click="addEffect('build')">Effet permanent</button>
        </div>

        <h3>Effets actifs</h3>
        <ul>
            <li v-for="effect of play.activeEffects" :key="effect.id" :class="{ 'disabled-entry': effect.disabled }">
                <label
                    ><input type="checkbox" :checked="!effect.disabled" @change="toggle('play', effect.id)" />
                    {{ effect.name }}</label
                >
                <small class="muted"> {{ describe(effect) }}{{ effect.concentration ? " · concentration" : "" }}</small>
                <button type="button" @click="remove('play', effect.id)">✕</button>
            </li>
            <li v-if="play.activeEffects.length === 0" class="muted">Aucun.</li>
        </ul>

        <h3>Effets permanents</h3>
        <ul>
            <li v-for="effect of build.customEffects" :key="effect.id" :class="{ 'disabled-entry': effect.disabled }">
                <label
                    ><input type="checkbox" :checked="!effect.disabled" @change="toggle('build', effect.id)" />
                    {{ effect.name }}</label
                >
                <small class="muted"> {{ describe(effect) }}</small>
                <button type="button" @click="remove('build', effect.id)">✕</button>
            </li>
            <li v-for="effect of automatic" :key="effect.id">
                <span>{{ effect.name }}</span> <small class="muted">(règles) {{ describe(effect) }}</small>
            </li>
        </ul>

        <h3>Valeurs imposées</h3>
        <p class="muted">Une valeur saisie ici remplace le calcul ; laisser vide pour revenir au calcul.</p>
        <div class="grid">
            <label v-for="entry of overridable" :key="entry.id" class="box">
                <h4>{{ entry.label }}</h4>
                <input
                    type="text"
                    inputmode="decimal"
                    :value="build.overrides[entry.id] ?? ''"
                    :data-override="entry.id"
                    @change="setOverride(entry.id, ($event.target as HTMLInputElement).value)"
                />
            </label>
        </div>
    </div>
</template>
