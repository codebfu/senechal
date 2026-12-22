import { ref } from "vue";

import { gameState } from "../../game/systems/game/state";

import { isMapFile } from "./parse";

// Fenêtre d'import de carte (MJ), et fichiers déposés sur la carte en attente d'import
export const mapImportVisible = ref(false);
export const droppedFiles = ref<File[]>([]);

export function openMapImport(files: File[] = []): void {
    droppedFiles.value = files;
    mapImportVisible.value = true;
}

/** Fichiers déposés sur la carte : ouvre l'import si l'un d'eux est une carte. Renvoie vrai si le dépôt est traité. */
export function importDroppedMap(files: FileList): boolean {
    if (!gameState.raw.isDm || ![...files].some((file) => isMapFile(file))) return false;
    openMapImport([...files]);
    return true;
}
