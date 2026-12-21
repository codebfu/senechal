import type { DiceRollResult } from "../../apiTypes";

// Informations d'un jet enregistré par le serveur (C1, C5), conservées dans l'historique
export interface DiceRollMeta {
    id: number;
    rolledBy: string;
    shareWith: DiceRollResult["shareWith"];
    targets: readonly string[];
    manual: boolean;
    timestamp: string;
}

// Jet manuel en cours de saisie : une ligne par groupe de dés de l'expression
export interface ManualDiceEntry {
    // Texte saisi par le joueur (avec ses variables), relancé tel quel une fois les valeurs saisies
    input: string;
    groups: { label: string; amount: number; sides: number }[];
}

export function toRollMeta(result: DiceRollResult): DiceRollMeta {
    return {
        id: result.id,
        rolledBy: result.rolledBy,
        shareWith: result.shareWith,
        targets: result.targets ?? [],
        manual: result.manual ?? false,
        timestamp: result.timestamp,
    };
}
