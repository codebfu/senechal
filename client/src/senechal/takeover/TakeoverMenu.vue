<script setup lang="ts">
// Sénéchal (C3) : menu du MJ pour « jouer en tant que » ou « voir comme » un joueur, connecté ou non
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import { Role } from "../../game/models/role";
import { playerState } from "../../game/systems/players/state";

import { takeoverState } from "./state";

import { endTakeover, myTakeovers, requestTakeover, viewAs } from ".";

const { t } = useI18n();

const players = computed(() =>
    [...playerState.reactive.players.values()]
        .filter((player) => player.role === Role.Player)
        .map((player) => player.name)
        .sort((a, b) => a.localeCompare(b)),
);

function takeoverOf(player: string): (typeof myTakeovers.value)[number] | undefined {
    return myTakeovers.value.find((takeover) => takeover.player === player);
}

async function togglePlay(player: string): Promise<void> {
    const takeover = takeoverOf(player);
    if (takeover === undefined) await requestTakeover(player);
    else await endTakeover(takeover.id);
}

async function toggleView(player: string): Promise<void> {
    await viewAs(takeoverState.viewingAs === player ? undefined : player);
}

function playTitle(player: string): string {
    const takeover = takeoverOf(player);
    if (takeover === undefined) return t("senechal.takeover.menu.play_title", { player });
    if (takeover.status === "pending") return t("senechal.takeover.menu.pending_title", { player });
    return t("senechal.takeover.menu.give_back_title", { player });
}
</script>

<template>
    <button class="menu-accordion">
        {{ t("senechal.takeover.menu.title") }}
    </button>
    <div class="menu-accordion-panel">
        <div id="menu-takeover" class="menu-accordion-subpanel">
            <div v-for="player of players" :key="player" :data-player="player">
                <div class="menu-accordion-subpanel-text">{{ player }}</div>
                <div
                    class="takeover-action play"
                    :class="{ on: takeoverOf(player) !== undefined }"
                    :title="playTitle(player)"
                    @click="togglePlay(player)"
                >
                    <font-awesome-icon icon="hand-paper" />
                </div>
                <div
                    class="takeover-action view"
                    :class="{ on: takeoverState.viewingAs === player }"
                    :title="t('senechal.takeover.menu.view_title', { player })"
                    @click="toggleView(player)"
                >
                    <font-awesome-icon icon="eye" />
                </div>
            </div>
            <div v-if="players.length === 0">
                {{ t("game.ui.menu.MenuBar.no_players") }}
            </div>
        </div>
    </div>
</template>

<style scoped lang="scss">
.takeover-action {
    cursor: pointer;
    padding: 0 0.4rem;
    opacity: 0.5;

    &.on {
        opacity: 1;
        color: #1d5d38;
    }

    &:hover {
        opacity: 1;
    }
}
</style>
