import { watch } from "vue";

import type { TakeoverActionInfo, TakeoverInfo } from "../../apiTypes";
import { socket } from "../../game/api/socket";
import { gameState } from "../../game/systems/game/state";

import { takeoverState } from "./state";

import { loadTakeovers, setTakeovers, viewAs } from ".";

socket.on("Senechal.Takeover.State", (takeovers: TakeoverInfo[]) => {
    setTakeovers(takeovers);
});

socket.on("Senechal.Takeover.Journal.Add", (actions: TakeoverActionInfo[]) => {
    takeoverState.journal.push(...actions);
});

socket.on("Senechal.ViewAs.State", (viewers: string[]) => {
    takeoverState.viewedBy = viewers;
});

// À l'ouverture de la partie (et à la reconnexion)
socket.on("Room.Info.Set", async () => {
    try {
        await loadTakeovers();
    } catch (error) {
        console.error("Could not load the takeovers", error);
    }
});

// Le MJ quitte le mode faux joueur par le bouton de PlanarAlly : fin du « voir comme »
watch(
    () => gameState.reactive.isFakePlayer,
    async (isFakePlayer) => {
        if (!isFakePlayer && takeoverState.viewingAs !== undefined) await viewAs(undefined);
    },
);
