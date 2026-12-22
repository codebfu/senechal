<script setup lang="ts">
// Homebrew feats, species, backgrounds and subclasses given to the character: their effects then apply.
import { type Homebrew, HOMEBREW_LABELS, homebrewEntries, syncPlay } from "@senechal/character";
import { computed, ref } from "vue";

import { contentVersion } from "../contentVersion";
import { character, update } from "../state";

const choice = ref("");
const message = ref("");

const available = computed<Homebrew[]>(() => {
    void contentVersion.value;
    return homebrewEntries().filter((entry) => ["feat", "species", "background", "subclass"].includes(entry.kind));
});

function give(): void {
    const entry = available.value.find((candidate) => candidate.id === choice.value);
    if (entry === undefined) return;
    const ref = { name: entry.name, srd: entry.id };
    message.value = "";
    update((draft) => {
        if (entry.kind === "feat" && !draft.build.feats.some((feat) => feat.srd === entry.id))
            draft.build.feats.push(ref);
        if (entry.kind === "species") draft.build.species = ref;
        if (entry.kind === "background") draft.build.background = ref;
        if (entry.kind === "subclass") {
            const klass = draft.build.classes.find(
                (candidate) => candidate.id === (entry as { parent?: string }).parent,
            );
            if (klass === undefined) {
                message.value = "Le personnage n'a pas la classe de cette sous-classe.";
                return draft;
            }
            klass.subclass = ref;
        }
        return syncPlay(draft);
    });
    choice.value = "";
}

const used = computed(() => {
    const build = character.value!.build;
    return [
        ...build.feats,
        build.species,
        build.background,
        ...build.classes.map((entry) => entry.subclass ?? null),
    ].filter((ref) => ref?.srd?.startsWith("hb-") === true);
});
</script>

<template>
    <div v-if="available.length > 0 || used.length > 0" class="homebrew-refs">
        <h3>Contenu maison</h3>
        <p v-if="used.length > 0" class="muted">Utilisé : {{ used.map((ref) => ref!.name).join(", ") }}</p>
        <div class="row">
            <select v-model="choice" data-testid="homebrew-choice">
                <option value="">— choisir —</option>
                <option v-for="entry of available" :key="entry.id" :value="entry.id">
                    {{ HOMEBREW_LABELS[entry.kind] }} : {{ entry.name }}
                </option>
            </select>
            <button type="button" data-testid="homebrew-give" :disabled="choice === ''" @click="give">
                Donner au personnage
            </button>
        </div>
        <p v-if="message" class="error">{{ message }}</p>
    </div>
</template>
