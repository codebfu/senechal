import { buildState } from "../../../core/systems/state";

interface ReactiveChatState {
    enableChat: boolean;
    enableDice: boolean;
    // Sénéchal : saisie des résultats de vrais dés
    enableManualDice: boolean;
}

const state = buildState<ReactiveChatState>({
    enableChat: false,
    enableDice: false,
    enableManualDice: true,
});

export const roomState = {
    ...state,
};
