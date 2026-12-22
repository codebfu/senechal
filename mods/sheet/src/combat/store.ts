// Combat state shared by the DM panel and the players' roll prompt: the room DataBlock with the roll requests,
// the character and creature DataBlocks of the tokens, and token ownership.

import type { DataBlock, DiceRollOutcome, GlobalId } from "@planarally/mod-api";
import {
    COMBAT_BLOCK,
    type Character,
    type CombatLog,
    type Creature,
    type RequestResult,
    addResult,
    emptyCombatLog,
    missingResults,
    naturalD20,
} from "@senechal/character";
import { computed, shallowRef, toRaw, watch } from "vue";

import { BLOCK_NAME, useApi } from "../state";

export const CREATURE_BLOCK = "creature";

type Stored<T> = T & Record<string, unknown>;

export const combatBlock = shallowRef<DataBlock<Stored<CombatLog>>>();
export const combatLog = computed<CombatLog>(() => combatBlock.value?.reactiveData.value ?? emptyCombatLog());

let pollTimer: ReturnType<typeof setInterval> | undefined;

/** Loads the room DataBlock of the fight; the DM creates it, players wait until it exists. */
export async function initCombatBlock(isDm: boolean): Promise<void> {
    const game = useApi();
    const repr = { category: "room" as const, name: COMBAT_BLOCK };
    const block = isDm
        ? await game.getOrLoadDataBlock<Stored<CombatLog>>(repr, {
              createOnServer: true,
              defaultData: () => emptyCombatLog() as Stored<CombatLog>,
          })
        : await game.getOrLoadDataBlock<Stored<CombatLog>>(repr);
    if (block !== undefined) {
        combatBlock.value = block;
        return;
    }
    // Created later by the DM: the host materialises it when the creation is broadcast.
    pollTimer = setInterval(() => {
        const found = game.getDataBlock<Stored<CombatLog>>(repr);
        if (found !== undefined) {
            combatBlock.value = found;
            clearInterval(pollTimer);
            pollTimer = undefined;
        }
    }, 2000);
}

export function disposeCombatBlock(): void {
    if (pollTimer !== undefined) clearInterval(pollTimer);
    pollTimer = undefined;
    combatBlock.value = undefined;
    mine.clear();
}

function clone<T>(value: T): T {
    return JSON.parse(JSON.stringify(toRaw(value))) as T;
}

/** Changes a copy of a DataBlock's latest data, then saves it for everyone. */
export function writeBlock<T>(block: DataBlock<Stored<T>>, change: (draft: T) => T | void): T {
    const draft = clone(block.data) as T;
    const next = (change(draft) ?? draft) as Stored<T>;
    block.updateData(next);
    block.sync();
    return next;
}

export function writeLog(change: (log: CombatLog) => CombatLog | void): void {
    const block = combatBlock.value;
    if (block === undefined) throw new Error("Le combat n'est pas encore chargé");
    writeBlock<CombatLog>(block, change);
}

// Answers given from this client, written again if a concurrent write drops them.
const mine = new Map<string, { id: string; target: string; result: RequestResult }>();

export function answer(id: string, target: string, result: RequestResult): void {
    mine.set(`${id}:${target}`, { id, target, result });
    writeLog((log) => addResult(log, id, target, result));
}

watch(combatLog, (log) => {
    const missing = missingResults(log, mine);
    if (missing.length === 0) return;
    writeLog((latest) => missing.reduce((acc, entry) => addResult(acc, entry.id, entry.target, entry.result), latest));
});

// Token DataBlocks

export async function characterBlock(shape: GlobalId): Promise<DataBlock<Stored<Character>> | undefined> {
    return useApi().getOrLoadDataBlock<Stored<Character>>({ category: "shape", name: BLOCK_NAME, shape });
}

export async function creatureBlock(shape: GlobalId): Promise<DataBlock<Stored<Creature>> | undefined> {
    return useApi().getOrLoadDataBlock<Stored<Creature>>({ category: "shape", name: CREATURE_BLOCK, shape });
}

export function createCreatureBlock(
    shape: GlobalId,
    creature: Creature,
    companion = false,
): DataBlock<Stored<Creature>> {
    const game = useApi();
    const repr = { category: "shape" as const, name: CREATURE_BLOCK, shape };
    const existing = game.getDataBlock<Stored<Creature>>(repr);
    const access = companion ? ({ read: "owner", write: "owner" } as const) : ({ read: "dm", write: "dm" } as const);
    if (existing !== undefined) {
        existing.updateData(creature as Stored<Creature>);
        existing.sync();
        void existing.setAccess(access);
        return existing;
    }
    return game.createDataBlock<Stored<Creature>>(repr, creature as Stored<Creature>, {
        createOnServer: true,
        access,
    });
}

/** A character sheet counts once it has a class; an empty sheet opened by mistake doesn't. */
export function isCharacter(character: Character | undefined): character is Character {
    return character !== undefined && character.build.classes.length > 0;
}

// Ownership: `shapes.load` resolves only for tokens the user can edit (the DM can edit them all).
const owned = new Map<GlobalId, Promise<boolean>>();

export function owns(shape: GlobalId): Promise<boolean> {
    let known = owned.get(shape);
    if (known === undefined) {
        known = useApi()
            .shapes.load(shape)
            .then((handle) => {
                handle?.release();
                return handle !== undefined;
            })
            .catch(() => false);
        owned.set(shape, known);
    }
    return known;
}

export interface Rolled {
    total: number;
    natural: number | null;
}

export function rolled(outcome: DiceRollOutcome): Rolled {
    return { total: outcome.total, natural: naturalD20(outcome.parts) };
}
