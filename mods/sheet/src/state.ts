// État du mod : API de la partie, fiche ouverte et enregistrement dans le DataBlock du token.
// La fiche est un DataBlock de token (« owner ») : le propriétaire du token et le MJ la lisent et la modifient.

import type { DataBlock, GameApi, GlobalId } from "@planarally/mod-api";
import { type Character, emptyBuild, evaluate, newCharacter } from "@senechal/character";
import { computed, shallowRef, toRaw } from "vue";

import { contentVersion } from "./contentVersion";

export const TAG = "senechal.sheet";
export const BLOCK_NAME = "personnage";

export const api = shallowRef<GameApi>();

// Les DataBlocks demandent un objet indexable : la fiche est enregistrée telle quelle en JSON.
type Stored = Character & Record<string, unknown>;

interface OpenSheet {
    shape: GlobalId;
    block: DataBlock<Stored>;
}

export const opened = shallowRef<OpenSheet | null>(null);

export function useApi(): GameApi {
    if (api.value === undefined) throw new Error("API de la partie indisponible");
    return api.value;
}

export async function openSheet(shape: GlobalId, name = "Personnage"): Promise<boolean> {
    const game = useApi();
    const block = await game.getOrLoadDataBlock<Stored>(
        { category: "shape", name: BLOCK_NAME, shape },
        { createOnServer: true, defaultData: () => newCharacter(String(shape), emptyBuild(name)) as Stored },
    );
    if (block === undefined) return false;
    opened.value = { shape, block };
    return true;
}

export function closeSheet(): void {
    opened.value = null;
}

export const character = computed<Character | null>(() => opened.value?.block.reactiveData.value ?? null);
export const evaluated = computed(() => {
    // Homebrew content changes the evaluation too.
    void contentVersion.value;
    return character.value === null ? null : evaluate(character.value);
});

/** Modifie une copie de la fiche puis l'enregistre (synchronisée avec les autres clients). */
export function update(change: (draft: Character) => Character | void): void {
    const sheet = opened.value;
    if (sheet === null) return;
    const draft = JSON.parse(JSON.stringify(toRaw(sheet.block.data))) as Character;
    sheet.block.updateData((change(draft) ?? draft) as Stored);
    sheet.block.sync();
}
