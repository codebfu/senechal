// Character sheets of the party members, loaded once and kept up to date by their DataBlocks.

import type { DataBlock, GlobalId } from "@planarally/mod-api";
import { type Character, type EvaluatedCharacter, evaluate } from "@senechal/character";
import { computed, shallowReactive, watch } from "vue";

import { characterBlock, isCharacter, writeBlock } from "../combat/store";
import { contentVersion } from "../contentVersion";

import { party } from "./blocks";

type Stored = Character & Record<string, unknown>;

const blocks = shallowReactive(new Map<string, DataBlock<Stored> | null>());

export interface Member {
    shape: GlobalId;
    name: string;
    character: Character | null;
    evaluated: EvaluatedCharacter | null;
}

export const members = computed<Member[]>(() => {
    void contentVersion.value;
    return party.data.value.members.map((member) => {
        const character = blocks.get(member.shape)?.reactiveData.value ?? null;
        const valid = isCharacter(character ?? undefined) ? character : null;
        return {
            shape: member.shape as GlobalId,
            name: valid?.build.name ?? member.name,
            character: valid,
            evaluated: valid === null ? null : evaluate(valid),
        };
    });
});

export function watchMembers(): () => void {
    return watch(
        () => party.data.value.members.map((member) => member.shape),
        async (shapes) => {
            for (const shape of shapes) {
                if (blocks.get(shape)) continue;
                blocks.set(shape, (await characterBlock(shape as GlobalId)) ?? null);
            }
        },
        { immediate: true },
    );
}

/** Retries the members whose sheet wasn't created yet. */
export async function refreshMembers(): Promise<void> {
    for (const member of party.data.value.members) {
        if (blocks.get(member.shape)) continue;
        blocks.set(member.shape, (await characterBlock(member.shape as GlobalId)) ?? null);
    }
}

export function changeMember(shape: string, change: (character: Character) => Character): boolean {
    const block = blocks.get(shape);
    if (!block || !isCharacter(block.data)) return false;
    writeBlock<Character>(block, change);
    return true;
}

export function addToParty(shape: GlobalId, name: string): void {
    party.write((data) => {
        if (!data.members.some((member) => member.shape === shape)) data.members.push({ shape, name });
    });
}

export function removeFromParty(shape: string): void {
    party.write((data) => {
        data.members = data.members.filter((member) => member.shape !== shape);
    });
}
