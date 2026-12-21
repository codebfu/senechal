// Repos court et repos long (règles 2024) et ressources de personnage.

import type { DeathSaves, HitPoints } from "./combat";

export type Reset = "short" | "long" | "none";

export interface Resource {
    id: string;
    name: string;
    max: number;
    used: number;
    reset: Reset;
}

export interface CharacterState {
    hp: HitPoints;
    /** Dés de vie dépensés, par taille de dé. */
    hitDiceUsed: Record<number, number>;
    /** Emplacements dépensés, du 1er au 9e niveau. */
    slotsUsed: number[];
    pactUsed: number;
    resources: Resource[];
    deathSaves: DeathSaves;
    exhaustion: number;
}

export function freshState(hpMax: number): CharacterState {
    return {
        hp: { current: hpMax, max: hpMax, temp: 0 },
        hitDiceUsed: {},
        slotsUsed: Array.from({ length: 9 }, () => 0),
        pactUsed: 0,
        resources: [],
        deathSaves: { successes: 0, failures: 0 },
        exhaustion: 0,
    };
}

function resetResources(resources: readonly Resource[], kinds: readonly Reset[]): Resource[] {
    return resources.map((resource) => (kinds.includes(resource.reset) ? { ...resource, used: 0 } : resource));
}

/**
 * Repos court : chaque dé de vie dépensé rend son résultat + le modificateur de Con (au moins 0) ;
 * les emplacements de pacte et les ressources « repos court » reviennent.
 */
export function shortRest(
    state: CharacterState,
    spent: readonly { die: number; roll: number }[],
    conModifier: number,
    available: Readonly<Record<number, number>>,
): CharacterState {
    const used = { ...state.hitDiceUsed };
    let healing = 0;
    for (const { die, roll } of spent) {
        if ((used[die] ?? 0) >= (available[die] ?? 0)) throw new Error(`Plus de dé de vie d${die} disponible`);
        used[die] = (used[die] ?? 0) + 1;
        healing += Math.max(0, roll + conModifier);
    }
    return {
        ...state,
        hp: { ...state.hp, current: Math.min(state.hp.max, state.hp.current + healing) },
        hitDiceUsed: used,
        pactUsed: 0,
        resources: resetResources(state.resources, ["short"]),
    };
}

/**
 * Repos long 2024 : tous les PV et tous les dés de vie reviennent, les PV temporaires disparaissent,
 * l'épuisement baisse d'un niveau, emplacements et ressources sont restaurés.
 */
export function longRest(state: CharacterState): CharacterState {
    return {
        ...state,
        hp: { ...state.hp, current: state.hp.max, temp: 0 },
        hitDiceUsed: {},
        slotsUsed: state.slotsUsed.map(() => 0),
        pactUsed: 0,
        resources: resetResources(state.resources, ["short", "long"]),
        deathSaves: { successes: 0, failures: 0 },
        exhaustion: Math.max(0, state.exhaustion - 1),
    };
}

export function spendSlot(state: CharacterState, level: number, slots: readonly number[]): CharacterState {
    const index = level - 1;
    if ((state.slotsUsed[index] ?? 0) >= (slots[index] ?? 0)) throw new Error(`Plus d'emplacement de niveau ${level}`);
    return { ...state, slotsUsed: state.slotsUsed.map((used, i) => (i === index ? used + 1 : used)) };
}

export function useResource(state: CharacterState, id: string, amount = 1): CharacterState {
    const resource = state.resources.find((entry) => entry.id === id);
    if (resource === undefined) throw new Error(`Ressource inconnue : ${id}`);
    if (resource.used + amount > resource.max) throw new Error(`Ressource épuisée : ${resource.name}`);
    return {
        ...state,
        resources: state.resources.map((entry) => (entry.id === id ? { ...entry, used: entry.used + amount } : entry)),
    };
}
