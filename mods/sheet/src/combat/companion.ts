// Companions and familiars: a creature DataBlock readable and writable by the token's owner, so the player
// runs it from their own window (the DM keeps full access).

import type { DataBlock, GlobalId } from "@planarally/mod-api";
import type { Creature } from "@senechal/character";
import { computed, shallowRef } from "vue";

import { useApi } from "../state";

import { creatureBlock } from "./store";

type Stored = Creature & Record<string, unknown>;

export const companion = shallowRef<DataBlock<Stored> | null>(null);
export const companionData = computed<Creature | null>(() => companion.value?.reactiveData.value ?? null);

export async function openCompanion(shape: GlobalId): Promise<boolean> {
    const block = await creatureBlock(shape);
    if (block === undefined || block.data.version !== 1) {
        await useApi().ui.modals.confirm("Compagnon", "Ce token n'est pas un compagnon de votre personnage.", {
            showNo: false,
        });
        return false;
    }
    companion.value = block;
    return true;
}

export function closeCompanion(): void {
    companion.value = null;
}

export function updateCompanion(change: (creature: Creature) => Creature): void {
    const block = companion.value;
    if (block === null) return;
    block.updateData(change(JSON.parse(JSON.stringify(block.data)) as Creature) as Stored);
    block.sync();
}
