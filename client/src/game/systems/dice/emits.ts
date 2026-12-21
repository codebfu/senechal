import type { DiceHistory, DiceRollRequest, DiceRollResponse } from "../../../apiTypes";
import { socket } from "../../api/socket";

// Sénéchal (C1) : le jet est tiré par le serveur, qui renvoie le résultat ou l'erreur à afficher.
// Le serveur diffuse lui-même le résultat aux autres joueurs autorisés à le voir.
export async function requestDiceRoll(request: DiceRollRequest): Promise<DiceRollResponse> {
    return (await socket.emitWithAck("Dice.Roll", request)) as DiceRollResponse;
}

// Sénéchal (C1) : jets récents de la campagne visibles par ce joueur
export async function requestDiceHistory(): Promise<DiceHistory> {
    return (await socket.emitWithAck("Dice.History")) as DiceHistory;
}
