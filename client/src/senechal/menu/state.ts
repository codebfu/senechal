import type { MenuButton } from "@planarally/mod-api";
import { markRaw, reactive } from "vue";

// Sénéchal (C9) : boutons ajoutés par les mods dans le menu de gauche (outils du MJ, journal, documents…).

export const modMenuButtons = reactive<MenuButton[]>([]);

export function registerMenuButton(button: MenuButton): () => void {
    const entry = markRaw({ ...button });
    modMenuButtons.push(entry);
    return () => {
        const index = modMenuButtons.indexOf(entry);
        if (index !== -1) modMenuButtons.splice(index, 1);
    };
}
