<script setup lang="ts">
// Handouts: the DM writes a text (and an image link) and sends it to everyone or to one character;
// players read what they received.
import { computed, ref } from "vue";

import { useApi } from "../state";

import { newId } from "./blocks";
import { type ListedHandout, deleteHandout, handouts, sendHandout } from "./handouts";
import { members } from "./members";
import { closeTool } from "./tools";

const game = useApi();
const Modal = game.components.Modal;
const isDm = computed(() => game.systemsState.game.reactive.isDm);

const draft = ref({ title: "", text: "", image: "", to: "" });
const openedId = ref<string | null>(null);
const opened = computed(() => handouts.value.find((item) => item.id === openedId.value) ?? null);

function send(): void {
    if (draft.value.title.trim() === "") return;
    sendHandout(
        {
            id: newId("document"),
            title: draft.value.title.trim(),
            text: draft.value.text,
            image: draft.value.image.trim(),
            sentAt: Date.now(),
        },
        draft.value.to === "" ? null : draft.value.to,
    );
    draft.value = { title: "", text: "", image: "", to: draft.value.to };
}

function remove(item: ListedHandout): void {
    deleteHandout(item);
    if (openedId.value === item.id) openedId.value = null;
}

function safeImage(url: string): string | null {
    return /^(https?:\/\/|\/)/.test(url) ? url : null;
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-tool-modal" @close="closeTool">
        <template #header="{ dragStart, dragEnd }">
            <div class="tool-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <h2>Documents</h2>
                <button type="button" class="tool-close" title="Fermer" @click="closeTool">✕</button>
            </div>
        </template>
        <div id="senechal-documents" class="tool-body">
            <form v-if="isDm" class="card" @submit.prevent="send">
                <div class="row">
                    <input v-model="draft.title" placeholder="Titre" required data-field="document-title" />
                    <select v-model="draft.to" data-field="document-to">
                        <option value="">Tout le monde</option>
                        <option v-for="member of members" :key="member.shape" :value="member.shape">
                            {{ member.name }}
                        </option>
                    </select>
                </div>
                <textarea v-model="draft.text" rows="5" placeholder="Texte du document" data-field="document-text" />
                <div class="row">
                    <input v-model="draft.image" placeholder="Adresse d'une image (facultatif)" />
                    <button type="submit" data-action="send-document">Envoyer</button>
                </div>
            </form>

            <div v-if="opened" class="card" data-testid="document">
                <h3>{{ opened.title }}</h3>
                <p class="muted">{{ opened.toName }} · {{ new Date(opened.sentAt).toLocaleString("fr-FR") }}</p>
                <img v-if="safeImage(opened.image)" :src="safeImage(opened.image)!" alt="" style="max-width: 100%" />
                <p style="white-space: pre-wrap">{{ opened.text }}</p>
                <button type="button" @click="openedId = null">Retour</button>
            </div>
            <table v-else>
                <tr v-for="item of handouts" :key="item.id" :data-document="item.title">
                    <td><a href="#" @click.prevent="openedId = item.id">{{ item.title }}</a></td>
                    <td class="muted">{{ item.toName }}</td>
                    <td class="muted">{{ new Date(item.sentAt).toLocaleDateString("fr-FR") }}</td>
                    <td v-if="isDm"><button type="button" @click="remove(item)">Supprimer</button></td>
                </tr>
                <tr v-if="handouts.length === 0">
                    <td class="muted">Aucun document.</td>
                </tr>
            </table>
        </div>
    </component>
</template>
