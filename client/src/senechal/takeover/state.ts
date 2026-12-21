import { reactive } from "vue";

import type { TakeoverActionInfo, TakeoverInfo } from "../../apiTypes";

// Sénéchal (C3) : prise de contrôle d'un joueur par le MJ
export const takeoverState = reactive({
    // Prises de contrôle en attente ou en cours dans la campagne (connues de tous : indicateur)
    takeovers: [] as TakeoverInfo[],
    // Joueur : journal des actions faites par le MJ à sa place
    journal: [] as TakeoverActionInfo[],
    // Joueur : MJ qui « voient comme » lui
    viewedBy: [] as string[],
    // MJ : joueur dont il a pris la vue (« voir comme »)
    viewingAs: undefined as string | undefined,
    // MJ : joueur au nom duquel il lance les dés (pendant une prise de contrôle active)
    rollAs: undefined as string | undefined,
});

// Joueur dont le MJ prend la vue : les accès aux tokens sont calculés comme pour lui (game/systems/access)
export function viewAsPlayer(): string | undefined {
    return takeoverState.viewingAs;
}
