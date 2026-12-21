import type { ModEvents } from "@planarally/mod-api";

const TAG = "senechal.bonjour";

export const events: ModEvents = {
    initGame() {
        // Signale le chargement : le test de bout en bout lit cet attribut et ce message.
        document.documentElement.dataset.senechalBonjour = "charge";
        console.info(`[${TAG}] mod chargé`);
    },
    dispose() {
        delete document.documentElement.dataset.senechalBonjour;
    },
};
