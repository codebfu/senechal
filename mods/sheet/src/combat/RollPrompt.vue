<script setup lang="ts">
// Requests of the DM aimed at the player's tokens: one button per roll to make.
import { ref } from "vue";

import { useApi } from "../state";

import { type PendingRoll, answerRequest, isBusy, pendingRolls } from "./prompt";

const Modal = useApi().components.Modal;
const error = ref("");

function describe(pending: PendingRoll): string {
    const request = pending.request;
    if (request.kind === "roll") return request.label;
    if (request.kind === "death") return `${pending.name} : jet contre la mort`;
    if (request.kind === "concentration") return `${pending.name} : concentration, DD ${request.dc ?? 10}`;
    return `${pending.name} : ${request.label}, sauvegarde DD ${request.dc ?? 10}`;
}

async function roll(pending: PendingRoll): Promise<void> {
    error.value = "";
    try {
        await answerRequest(pending);
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    }
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-roll-prompt">
        <template #header="{ dragStart, dragEnd }">
            <div class="prompt-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <strong>Jets demandés par le MJ</strong>
            </div>
        </template>
        <div id="senechal-roll-prompt">
            <p v-if="error" class="error">{{ error }}</p>
            <div
                v-for="pending of pendingRolls"
                :key="pending.key"
                class="prompt-row"
                :data-request="pending.request.kind"
            >
                <span>{{ describe(pending) }}</span>
                <button type="button" :disabled="isBusy(pending.key)" @click="roll(pending)">Lancer</button>
            </div>
        </div>
    </component>
</template>

<style>
.senechal-roll-prompt {
    width: min(420px, 94vw);
}

.senechal-roll-prompt .prompt-header {
    padding: 0.5rem 0.8rem;
    cursor: move;
    background: #fdf1dc;
}

.senechal-roll-prompt #senechal-roll-prompt {
    padding: 0.5rem 0.8rem;
}

.senechal-roll-prompt .prompt-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    padding: 0.3rem 0;
    border-bottom: 1px solid #eee;
}

.senechal-roll-prompt button {
    border: 1px solid #82c8a0;
    background: #eef8f2;
    border-radius: 0.3rem;
    cursor: pointer;
    padding: 0.2rem 0.6rem;
}

.senechal-roll-prompt .error {
    color: #b00020;
}
</style>
