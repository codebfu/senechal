// Création d'un personnage et synchronisation de l'état de jeu avec la fiche calculée.

import { freshState } from "@senechal/rules-5e";

import { evaluate } from "./evaluate";
import type { Character, CharacterBuild, PlayState } from "./model";

export function newCharacter(id: string, build: CharacterBuild): Character {
    const draft: Character = {
        version: 1,
        id,
        build,
        play: { ...freshState(0), conditions: [], activeEffects: [], heroicInspiration: false, notes: "" },
    };
    const hpMax = evaluate(draft).sheet.hpMax;
    return { ...draft, play: { ...draft.play, hp: { current: hpMax, max: hpMax, temp: 0 } } };
}

/**
 * Après un changement de construction (montée de niveau, réimport) : le maximum de PV suit la fiche,
 * les PV actuels gardent la même perte, et les dépenses au-delà des nouveaux maximums sont ramenées.
 */
export function syncPlay(character: Character): Character {
    const { sheet } = evaluate(character);
    const play: PlayState = character.play;
    const lost = Math.max(0, play.hp.max - play.hp.current);
    const hitDiceUsed = Object.fromEntries(
        Object.entries(play.hitDiceUsed).map(([die, used]) => [die, Math.min(used, sheet.hitDice[Number(die)] ?? 0)]),
    );
    return {
        ...character,
        play: {
            ...play,
            hp: { ...play.hp, max: sheet.hpMax, current: Math.max(0, sheet.hpMax - lost) },
            hitDiceUsed,
            slotsUsed: play.slotsUsed.map((used, index) => Math.min(used, sheet.spellSlots[index] ?? 0)),
            pactUsed: Math.min(play.pactUsed, sheet.pact.count),
        },
    };
}
