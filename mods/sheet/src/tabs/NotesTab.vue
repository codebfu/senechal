<script setup lang="ts">
import { computed } from "vue";

import { character, update } from "../state";

const build = computed(() => character.value!.build);

function set(field: "appearance" | "backstory" | "notes", value: string): void {
    update((draft) => {
        if (field === "notes") draft.play.notes = value;
        else draft.build[field] = value;
    });
}
</script>

<template>
    <div class="notes-tab">
        <h3>Notes de jeu</h3>
        <textarea
            rows="6"
            style="width: 100%"
            :value="character!.play.notes"
            @change="set('notes', ($event.target as HTMLTextAreaElement).value)"
        ></textarea>
        <h3>Apparence</h3>
        <textarea
            rows="3"
            style="width: 100%"
            :value="build.appearance"
            @change="set('appearance', ($event.target as HTMLTextAreaElement).value)"
        ></textarea>
        <h3>Histoire</h3>
        <textarea
            rows="6"
            style="width: 100%"
            :value="build.backstory"
            @change="set('backstory', ($event.target as HTMLTextAreaElement).value)"
        ></textarea>
        <p class="muted">
            Langues : {{ build.languages.join(", ") }} · Outils : {{ build.tools.join(", ") || "aucun" }}
        </p>
    </div>
</template>
