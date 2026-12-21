<script setup lang="ts">
// Sénéchal (C3) : prise de contrôle d'un joueur par le MJ, à l'écran
// - tout le monde voit quels joueurs sont contrôlés par le MJ ;
// - le joueur accepte ou refuse la demande, puis, pendant la prise de contrôle, son écran est en lecture seule
//   avec le journal des actions du MJ et un bouton pour reprendre la main ; il sait aussi quand le MJ « voit comme » lui ;
// - le MJ a des bandeaux pour rendre la main, annuler sa demande ou arrêter de « voir comme ».
// Monté hors de #ui pour rester visible quand le joueur masque l'interface.
import { computed, onMounted, onUnmounted, ref, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";

import { coreStore } from "../../store/core";

import { takeoverState } from "./state";

import { answerTakeover, endTakeover, isRealDm, myActiveTakeover, myPendingTakeover, myTakeovers, viewAs } from ".";

const { t } = useI18n();

// Horloge des comptes à rebours
const now = ref(Date.now());
let clock: number | undefined;

function secondsLeft(deadline: string): number {
    return Math.max(0, Math.ceil((Date.parse(deadline) - now.value) / 1000));
}

// Prises de contrôle des autres joueurs, visibles par tous
const othersControlled = computed(() =>
    takeoverState.takeovers.filter(
        (takeover) =>
            takeover.status === "active" &&
            takeover.player !== coreStore.state.username &&
            takeover.dm !== coreStore.state.username,
    ),
);

// Journal de la prise de contrôle en cours, le plus récent en haut
const currentJournal = computed(() => {
    const id = myActiveTakeover.value?.id;
    return takeoverState.journal.filter((action) => action.takeover === id).toReversed();
});

function time(timestamp: string): string {
    return new Date(timestamp).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    });
}

// Lecture seule : le clavier ne commande plus la partie (souris : la couche couvre tout l'écran)
const overlay = useTemplateRef<HTMLDivElement>("overlay");

function blockKeys(event: KeyboardEvent): void {
    if (myActiveTakeover.value === undefined) return;
    if (event.target instanceof Node && overlay.value?.contains(event.target) === true) return;
    event.stopPropagation();
    event.preventDefault();
}

onMounted(() => {
    clock = window.setInterval(() => {
        now.value = Date.now();
    }, 500);
    window.addEventListener("keydown", blockKeys, true);
    window.addEventListener("keyup", blockKeys, true);
});

onUnmounted(() => {
    window.clearInterval(clock);
    window.removeEventListener("keydown", blockKeys, true);
    window.removeEventListener("keyup", blockKeys, true);
});
</script>

<template>
    <div id="senechal-takeover">
        <!-- Bandeaux et indicateurs, en haut de l'écran -->
        <div class="takeover-bar">
            <template v-if="isRealDm">
                <div
                    v-for="takeover of myTakeovers"
                    :key="takeover.id"
                    class="takeover-pill dm"
                    :data-takeover="takeover.player"
                >
                    <template v-if="takeover.status === 'pending'">
                        {{
                            t("senechal.takeover.dm_pending", {
                                player: takeover.player,
                                seconds: secondsLeft(takeover.deadline),
                            })
                        }}
                        <button @click="endTakeover(takeover.id)">
                            {{ t("senechal.takeover.cancel") }}
                        </button>
                    </template>
                    <template v-else>
                        {{ t("senechal.takeover.dm_active", { player: takeover.player }) }}
                        <button @click="endTakeover(takeover.id)">
                            {{ t("senechal.takeover.give_back") }}
                        </button>
                    </template>
                </div>
                <div v-if="takeoverState.viewingAs !== undefined" id="senechal-viewing-as" class="takeover-pill view">
                    {{
                        t("senechal.takeover.viewing_as", {
                            player: takeoverState.viewingAs,
                        })
                    }}
                    <button @click="viewAs(undefined)">
                        {{ t("senechal.takeover.stop_view_as") }}
                    </button>
                </div>
            </template>
            <div v-for="takeover of othersControlled" :key="takeover.id" class="takeover-pill">
                {{ t("senechal.takeover.controlled", { player: takeover.player }) }}
            </div>
            <div v-if="takeoverState.viewedBy.length > 0" id="senechal-viewed-by" class="takeover-pill view">
                <font-awesome-icon icon="eye" />
                {{
                    t("senechal.takeover.viewed_by", {
                        dm: takeoverState.viewedBy.join(", "),
                    })
                }}
            </div>
        </div>

        <!-- Joueur : demande du MJ -->
        <div v-if="myPendingTakeover !== undefined" id="senechal-takeover-request" class="takeover-dialog">
            <p>{{ t("senechal.takeover.request", { dm: myPendingTakeover.dm }) }}</p>
            <p class="countdown">
                {{
                    t("senechal.takeover.auto_grant_in", {
                        seconds: secondsLeft(myPendingTakeover.deadline),
                    })
                }}
            </p>
            <div class="buttons">
                <button class="accept" @click="answerTakeover(myPendingTakeover.id, true)">
                    {{ t("senechal.takeover.accept") }}
                </button>
                <button @click="answerTakeover(myPendingTakeover.id, false)">
                    {{ t("senechal.takeover.refuse") }}
                </button>
            </div>
        </div>

        <!-- Joueur : le MJ joue à sa place, écran en lecture seule -->
        <div v-if="myActiveTakeover !== undefined" id="senechal-takeover-overlay" ref="overlay">
            <div class="takeover-dialog">
                <p>{{ t("senechal.takeover.active", { dm: myActiveTakeover.dm }) }}</p>
                <p class="hint">{{ t("senechal.takeover.read_only") }}</p>
                <div class="buttons">
                    <button class="accept" @click="endTakeover(myActiveTakeover.id)">
                        {{ t("senechal.takeover.take_back") }}
                    </button>
                </div>
                <h4>{{ t("senechal.takeover.journal") }}</h4>
                <ul class="journal">
                    <li v-for="action of currentJournal" :key="action.id">
                        <span class="time">{{ time(action.timestamp) }}</span>
                        {{ action.description }}
                    </li>
                </ul>
            </div>
        </div>
    </div>
</template>

<style scoped lang="scss">
// Au-dessus de l'interface de PlanarAlly, sous les fenêtres modales et les notifications (z-index 9999)
.takeover-bar {
    position: fixed;
    top: 0.5rem;
    left: 50%;
    transform: translateX(-50%);
    z-index: 9001;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.3rem;
}

.takeover-pill {
    background-color: #fff3cd;
    border: 1px solid #c9a227;
    border-radius: 1rem;
    padding: 0.25rem 0.8rem;
    font-size: 0.9rem;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);

    &.dm {
        background-color: #82c8a0;
        border-color: #4a8b66;
    }

    &.view {
        background-color: #d7e3fc;
        border-color: #5b7bc0;
    }

    button {
        margin-left: 0.5rem;
    }
}

.takeover-dialog {
    position: fixed;
    top: 4rem;
    left: 50%;
    transform: translateX(-50%);
    z-index: 9002;
    min-width: 20rem;
    max-width: 90vw;
    background-color: white;
    border: 2px solid #82c8a0;
    border-radius: 0.5rem;
    padding: 1rem 1.5rem;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);

    p {
        margin: 0 0 0.5rem;
    }

    .countdown,
    .hint {
        color: #555;
        font-size: 0.9rem;
    }

    .buttons {
        display: flex;
        gap: 0.5rem;
        justify-content: center;
        margin: 0.5rem 0;
    }

    button {
        padding: 0.4rem 1rem;
        cursor: pointer;
    }

    .accept {
        background-color: #82c8a0;
        border: 1px solid #4a8b66;
        font-weight: bold;
    }

    h4 {
        margin: 0.5rem 0 0.3rem;
    }

    .journal {
        max-height: 30vh;
        overflow-y: auto;
        margin: 0;
        padding-left: 1rem;
        font-size: 0.9rem;

        .time {
            color: #777;
            margin-right: 0.4rem;
        }
    }
}

// Couche transparente qui intercepte la souris : le joueur voit la partie sans pouvoir agir
#senechal-takeover-overlay {
    position: fixed;
    inset: 0;
    z-index: 9000;
    background-color: rgba(0, 0, 0, 0.15);
}
</style>
