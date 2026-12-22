<script setup lang="ts">
// Sound ambience: the DM keeps a list of tracks (links to uploaded assets or to the web) and plays one
// for the whole table; everyone sets their own volume.
import { computed, ref } from "vue";

import { useApi } from "../state";

import { blocked, resume, trackUrl, volume } from "./audio";
import { type Track, ambience, newId } from "./blocks";
import { closeTool } from "./tools";

const game = useApi();
const Modal = game.components.Modal;
const isDm = computed(() => game.systemsState.game.reactive.isDm);

const draft = ref({ name: "", url: "" });
const loop = ref(true);
const playing = computed(() => {
    const current = ambience.data.value.playing;
    return current === null ? null : (ambience.data.value.tracks.find((track) => track.id === current.track) ?? null);
});
const valid = computed(() => draft.value.name.trim() !== "" && trackUrl(draft.value.url) !== null);

function add(): void {
    if (!valid.value) return;
    ambience.write((data) => {
        data.tracks.push({ id: newId("piste"), name: draft.value.name.trim(), url: draft.value.url.trim() });
    });
    draft.value = { name: "", url: "" };
}

function play(track: Track): void {
    ambience.write((data) => {
        data.playing = { track: track.id, startedAt: Date.now(), loop: loop.value };
    });
}

function stopAll(): void {
    ambience.write((data) => {
        data.playing = null;
    });
}

function remove(track: Track): void {
    ambience.write((data) => {
        data.tracks = data.tracks.filter((item) => item.id !== track.id);
        if (data.playing?.track === track.id) data.playing = null;
    });
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-tool-modal" @close="closeTool">
        <template #header="{ dragStart, dragEnd }">
            <div class="tool-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <h2>Ambiance sonore</h2>
                <button type="button" class="tool-close" title="Fermer" @click="closeTool">✕</button>
            </div>
        </template>
        <div id="senechal-ambience" class="tool-body">
            <div class="card">
                <p data-testid="now-playing">
                    {{ playing ? `En cours : ${playing.name}` : "Aucune ambiance." }}
                </p>
                <button v-if="blocked" type="button" @click="resume">Activer le son</button>
                <label>
                    Mon volume
                    <input v-model.number="volume" type="range" min="0.05" max="1" step="0.05" />
                </label>
            </div>
            <template v-if="isDm">
                <table>
                    <tr v-for="track of ambience.data.value.tracks" :key="track.id" :data-track="track.name">
                        <td>{{ track.name }}</td>
                        <td>
                            <button type="button" data-action="play" @click="play(track)">Jouer</button>
                            <button type="button" @click="remove(track)">Supprimer</button>
                        </td>
                    </tr>
                </table>
                <div class="row">
                    <label><input v-model="loop" type="checkbox" /> En boucle</label>
                    <button type="button" :disabled="!playing" @click="stopAll">Arrêter</button>
                </div>
                <form class="card" @submit.prevent="add">
                    <p class="muted">
                        Lien vers un fichier audio : téléversez-le dans les ressources puis copiez son adresse
                        (/static/assets/…), ou collez une adresse web.
                    </p>
                    <div class="row">
                        <input v-model="draft.name" placeholder="Nom (Taverne, Combat…)" />
                        <input v-model="draft.url" placeholder="Adresse du fichier" />
                        <button type="submit" :disabled="!valid">Ajouter</button>
                    </div>
                </form>
            </template>
        </div>
    </component>
</template>
