import type { Part, RollResult } from "@planarally/dice/core";

import type { DiceRollResult } from "../../../apiTypes";
import { toRollMeta } from "../../../senechal/dice/types";
import { coreStore } from "../../../store/core";
import { socket } from "../../api/socket";

import { requestDiceHistory } from "./emits";

import { diceSystem } from ".";

socket.on("Dice.Roll.Result", (data: DiceRollResult) => {
    const roll = JSON.parse(data.roll) as RollResult<Part>;
    const meta = toRollMeta(data);
    const rollString = diceSystem.addToHistory(
        roll,
        data.player,
        data.input === undefined || data.input === null ? undefined : { display: data.input },
        meta,
    );

    diceSystem.showRollToast(data.player, rollString, roll, meta);
});

// Sénéchal (C1) : à l'ouverture de la partie, l'historique des jets est repris du serveur
socket.on("Room.Info.Set", async () => {
    try {
        const { rolls } = await requestDiceHistory();
        diceSystem.loadHistory(rolls, coreStore.state.username);
    } catch (error) {
        console.error("Could not load the dice history", error);
    }
});
