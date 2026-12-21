<script setup lang="ts">
// Sénéchal : options de l'outil de dés ajoutées à PlanarAlly
// - choix des joueurs qui voient le jet (C5) ;
// - jets manuels avec de vrais dés, et saisie de leurs valeurs ;
// - pour le MJ qui joue à la place d'un joueur, au nom de qui lancer (C3).
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useToast } from "vue-toastification";

import { Role } from "../../game/models/role";
import { diceState } from "../../game/systems/dice/state";
import { playerState } from "../../game/systems/players/state";
import { roomState } from "../../game/systems/room/state";
import { coreStore } from "../../store/core";
import { playersIControl } from "../takeover";
import { takeoverState } from "../takeover/state";

import { cancelManualRoll, submitManualRoll } from "./manual";

const { t } = useI18n();
const toast = useToast();

// Les MJ voient déjà tous les jets partagés : seuls les autres joueurs sont proposés
const otherPlayers = computed(() =>
    [...playerState.reactive.players.values()]
        .filter((player) => player.role === Role.Player && player.name !== coreStore.state.username)
        .map((player) => player.name)
        .sort((a, b) => a.localeCompare(b)),
);

function toggleTarget(name: string): void {
    const targets = diceState.mutableReactive.shareTargets;
    const index = targets.indexOf(name);
    if (index >= 0) targets.splice(index, 1);
    else targets.push(name);
}

const rollAs = computed({
    get: () => takeoverState.rollAs ?? "",
    set: (value: string) => {
        takeoverState.rollAs = value === "" ? undefined : value;
    },
});

const manualMode = computed({
    get: () => diceState.reactive.manualMode,
    set: (value: boolean) => {
        diceState.mutableReactive.manualMode = value;
    },
});

// Valeurs saisies, une liste de champs par groupe de dés
const values = ref<string[][]>([]);
watch(
    () => diceState.reactive.manualEntry,
    (entry) => {
        values.value = entry?.groups.map((group) => Array.from({ length: group.amount }, () => "")) ?? [];
    },
);

// Le MJ vient d'interdire les jets manuels : la saisie en cours est abandonnée
watch(
    () => roomState.reactive.enableManualDice,
    (enabled) => {
        if (!enabled) cancelManualRoll();
    },
);

const sending = ref(false);

async function submit(): Promise<void> {
    const entry = diceState.raw.manualEntry;
    if (entry === undefined) return;
    const parsed = entry.groups.map((group, g) => values.value[g]!.map((value) => Number.parseInt(value, 10)));
    for (const [g, group] of entry.groups.entries()) {
        if (parsed[g]!.some((value) => !Number.isInteger(value) || value < 1 || value > group.sides)) {
            toast.error(t("senechal.dice.manual_invalid", { dice: group.label, sides: group.sides }));
            return;
        }
    }
    sending.value = true;
    try {
        await submitManualRoll(parsed);
    } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
    } finally {
        sending.value = false;
    }
}
</script>

<template>
    <div class="senechal-dice-options">
        <label v-if="playersIControl.length > 0" class="roll-as">
            {{ t("senechal.takeover.roll_as") }}
            <select id="senechal-roll-as" v-model="rollAs">
                <option value="">{{ t("senechal.takeover.roll_as_me") }}</option>
                <option v-for="player of playersIControl" :key="player" :value="player">{{ player }}</option>
            </select>
        </label>
        <div v-if="diceState.reactive.shareResult === 'players'" class="targets">
            <label>{{ t("senechal.dice.targets_label") }}</label>
            <div v-if="otherPlayers.length === 0" class="empty">{{ t("senechal.dice.no_other_players") }}</div>
            <label v-for="name of otherPlayers" :key="name" class="target">
                <input
                    type="checkbox"
                    :checked="diceState.reactive.shareTargets.includes(name)"
                    @change="toggleTarget(name)"
                />
                {{ name }}
            </label>
        </div>
        <label
            v-if="roomState.reactive.enableManualDice"
            class="manual-mode"
            :title="t('senechal.dice.manual_mode_title')"
        >
            <input v-model="manualMode" type="checkbox" />
            {{ t("senechal.dice.manual_mode") }}
        </label>
        <form v-if="diceState.reactive.manualEntry" class="manual-entry" @submit.prevent="submit">
            <div class="title">{{ t("senechal.dice.manual_entry_title") }}</div>
            <div v-for="(group, g) of diceState.reactive.manualEntry.groups" :key="g" class="group">
                <span class="label">{{ group.label }}</span>
                <input
                    v-for="(_, d) of values[g] ?? []"
                    :key="d"
                    v-model="values[g]![d]"
                    type="number"
                    inputmode="numeric"
                    min="1"
                    :max="group.sides"
                    :aria-label="`${group.label} ${d + 1}`"
                    required
                />
            </div>
            <div class="buttons">
                <button type="button" @click="cancelManualRoll">{{ t("senechal.dice.manual_cancel") }}</button>
                <button type="submit" :disabled="sending">{{ t("senechal.dice.manual_validate") }}</button>
            </div>
        </form>
    </div>
</template>

<style scoped lang="scss">
.senechal-dice-options {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin: 0.25rem 0;
    font-size: 90%;

    .targets {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.5rem;

        .empty {
            font-style: italic;
        }
    }

    // Case à cocher et libellé sur la même ligne
    .target,
    .manual-mode {
        display: flex;
        align-items: center;
        gap: 0.25rem;

        input {
            flex: none;
            width: auto;
            margin: 0;
        }
    }

    .manual-entry {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        padding: 0.5rem;
        border: solid 1px rgba(255, 152, 0, 0.8);
        border-radius: 0.5rem;

        .title {
            font-weight: bold;
        }

        .group {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 0.25rem;

            .label {
                min-width: 4rem;
            }

            input {
                width: 3.5rem;
            }
        }

        .buttons {
            display: flex;
            justify-content: flex-end;
            gap: 0.5rem;
        }
    }
}
</style>
