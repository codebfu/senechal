// Combat automation shared by characters and creatures: attack modes, damage with defenses and death saves,
// timed conditions and effects, concentration, and the attacks and spells a character can use.

import {
    type Ability,
    type Condition,
    type DamageInstance,
    type DamageResult,
    type Defenses,
    type DeathState,
    type Effect,
    type Modifier,
    type RollMode,
    applyDamage,
    attackHits,
    combineModes,
    criticalDice,
    damageAtZero,
    deathState,
    heal,
    modifiersFor,
} from "@senechal/rules-5e";
import { label, srd } from "@senechal/srd-data";

import type { Creature, DamagePart } from "./creature";
import { evaluate } from "./evaluate";
import type { Character } from "./model";

/**
 * Mode of an attack roll: advantage and disadvantage from the attacker's effects (`d20.attack…`)
 * and from the target's (`attackedBy`), plus situational ones chosen by the DM; any of each cancels out.
 */
export function attackMode(
    attacker: readonly Modifier[],
    target: readonly Modifier[],
    kind = "weapon",
    situational: RollMode = "normal",
): RollMode {
    const own = modifiersFor(attacker, `d20.attack.${kind}`);
    const against = modifiersFor(target, "attackedBy");
    const all = [...own, ...against];
    return combineModes(
        situational === "advantage" || all.some((mod) => mod.op === "advantage"),
        situational === "disadvantage" || all.some((mod) => mod.op === "disadvantage"),
    );
}

export function d20Dice(mode: RollMode): string {
    return mode === "advantage" ? "2d20kh1" : mode === "disadvantage" ? "2d20kl1" : "1d20";
}

/** Server notation: « 1d20 + 5 », « 2d6 + 1d4 - 1 ». */
export function withBonus(dice: string, bonus: number): string {
    return bonus === 0 ? dice : `${dice} ${bonus > 0 ? "+" : "-"} ${Math.abs(bonus)}`;
}

/** Natural d20 of a roll: the kept d20 of the first d20 group (works for 2d20kh1 and 2d20kl1). */
export function naturalD20(
    parts: readonly { kind: string; sides?: number; dice?: readonly { value: number; counted: boolean }[] }[],
): number | null {
    const group = parts.find((part) => part.kind === "dice" && part.sides === 20);
    return group?.dice?.find((die) => die.counted)?.value ?? null;
}

export interface AttackResolution {
    hit: boolean;
    critical: boolean;
}

export function resolveAttack(natural: number | null, total: number, ac: number): AttackResolution {
    // Without the natural die (manual roll), a natural 20 or 1 can't be detected.
    return natural === null ? { hit: total >= ac, critical: false } : attackHits(natural, total, ac);
}

/** Damage parts that apply: unconditional ones, plus those that need Advantage when the attack had it. */
export function appliedDamage(parts: readonly DamagePart[], mode: RollMode): DamagePart[] {
    return parts.filter(
        (part) => part.condition === undefined || (mode === "advantage" && /advantage/i.test(part.condition)),
    );
}

/** Damage expression of several parts, all dice doubled on a critical hit (2024 rules). */
export function damageFormula(parts: readonly DamagePart[], critical = false): string {
    return parts
        .map((part) => (critical ? criticalDice(part.dice) : part.dice))
        .join("+")
        .replace(/\s+/g, "")
        .replace(/([+-])/g, " $1 ")
        .trim();
}

/**
 * Splits a rolled damage total between its damage types, in proportion to each part's average,
 * so resistances apply per type. A single type gets everything.
 */
export function splitDamage(total: number, parts: readonly DamagePart[]): DamageInstance[] {
    const types = [...new Set(parts.map((part) => part.type))];
    if (types.length <= 1) return [{ amount: total, type: types[0] ?? "untyped" }];
    const weight = (dice: string): number =>
        [...dice.matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g)].reduce((sum, match) => {
            if (match[3] !== undefined) return sum + (Number(match[2] || "1") * (Number(match[3]) + 1)) / 2;
            return sum + (match[4] === "-" ? -1 : 1) * Number(match[5]);
        }, 0);
    const weights = types.map((type) =>
        parts.filter((part) => part.type === type).reduce((sum, part) => sum + Math.max(0, weight(part.dice)), 0),
    );
    const sum = weights.reduce((a, b) => a + b, 0) || 1;
    let left = total;
    return types.map((type, index) => {
        const amount = index === types.length - 1 ? left : Math.round((total * weights[index]!) / sum);
        left -= amount;
        return { amount: Math.max(0, amount), type };
    });
}

export function characterDefenses(character: Character): Defenses {
    const { sheet } = evaluate(character);
    return { resistances: sheet.resistances, immunities: sheet.immunities, vulnerabilities: sheet.vulnerabilities };
}

export interface CharacterDamage {
    character: Character;
    result: DamageResult;
    /** DC of the Constitution save to keep concentrating, when the character is concentrating. */
    concentrationDc: number | null;
    state: DeathState | "alive";
}

/** Damage to a character: defenses, temporary HP, failed death saves at 0 HP, instant death. */
export function damageCharacter(
    character: Character,
    instances: readonly DamageInstance[],
    critical = false,
): CharacterDamage {
    const play = character.play;
    const wasDown = play.hp.current === 0;
    const result = applyDamage(play.hp, instances, characterDefenses(character));
    let deathSaves = play.deathSaves;
    if (result.instantDeath) deathSaves = { successes: 0, failures: 3 };
    else if (wasDown && result.total > 0) {
        deathSaves = damageAtZero(deathSaves, result.total, play.hp.max, critical).saves;
    } else if (result.droppedToZero) deathSaves = { successes: 0, failures: 0 };
    // Unconscious at 0 HP: the character stops concentrating.
    const down = result.hp.current === 0;
    const next: Character = {
        ...character,
        play: { ...(down ? dropConcentration(play) : play), hp: result.hp, deathSaves },
    };
    const concentrating = play.activeEffects.some((effect) => effect.concentration === true && !effect.disabled);
    return {
        character: next,
        result,
        concentrationDc: concentrating && result.total > 0 && result.hp.current > 0 ? result.concentrationDc : null,
        state: result.hp.current > 0 ? "alive" : deathState(deathSaves),
    };
}

export function healCharacter(character: Character, amount: number): Character {
    const play = character.play;
    return {
        ...character,
        play: {
            ...play,
            hp: heal(play.hp, amount),
            deathSaves: play.hp.current === 0 && amount > 0 ? { successes: 0, failures: 0 } : play.deathSaves,
        },
    };
}

export interface CreatureDamage {
    creature: Creature;
    result: DamageResult;
    concentrationDc: number | null;
    defeated: boolean;
}

export function damageCreature(
    creature: Creature,
    instances: readonly DamageInstance[],
    defenses: Defenses,
): CreatureDamage {
    const result = applyDamage(creature.hp, instances, defenses);
    const concentrating = creature.activeEffects.some((effect) => effect.concentration === true);
    const next = { ...creature, hp: result.hp };
    // A creature without death saves dies at 0 HP and loses its concentration.
    return {
        creature: result.hp.current === 0 ? dropConcentration(next) : next,
        result,
        concentrationDc: concentrating && result.total > 0 && result.hp.current > 0 ? result.concentrationDc : null,
        defeated: result.hp.current === 0,
    };
}

/** Play state shared by characters (`play`) and creatures. */
export interface Tracked {
    conditions: Condition[];
    activeEffects: Effect[];
    conditionRounds?: Partial<Record<Condition, number>>;
}

/** Adds or removes a condition; `rounds` makes it end after that many of the creature's turns. */
export function setCondition<T extends Tracked>(state: T, condition: Condition, on: boolean, rounds?: number): T {
    const conditions = state.conditions.filter((entry) => entry !== condition);
    const conditionRounds = { ...state.conditionRounds };
    delete conditionRounds[condition];
    if (on) {
        conditions.push(condition);
        if (rounds !== undefined && rounds > 0) conditionRounds[condition] = rounds;
    }
    return { ...state, conditions, conditionRounds };
}

/**
 * End of the creature's turn: timed conditions and effects lose a round and end at zero.
 * Returns the names of what ended.
 */
export function endTurn<T extends Tracked>(state: T): { state: T; ended: string[] } {
    const ended: string[] = [];
    const conditionRounds: Partial<Record<Condition, number>> = {};
    let conditions = state.conditions;
    for (const [condition, rounds] of Object.entries(state.conditionRounds ?? {}) as [Condition, number][]) {
        if (!conditions.includes(condition)) continue;
        if (rounds <= 1) {
            conditions = conditions.filter((entry) => entry !== condition);
            ended.push(condition);
        } else conditionRounds[condition] = rounds - 1;
    }
    const activeEffects = state.activeEffects.flatMap((effect) => {
        if (effect.rounds === undefined) return [effect];
        if (effect.rounds <= 1) {
            ended.push(effect.name);
            return [];
        }
        return [{ ...effect, rounds: effect.rounds - 1 }];
    });
    return { state: { ...state, conditions, conditionRounds, activeEffects }, ended };
}

export function dropConcentration<T extends Pick<Tracked, "activeEffects">>(state: T): T {
    return { ...state, activeEffects: state.activeEffects.filter((effect) => effect.concentration !== true) };
}

/** Starts concentrating on a spell: a creature concentrates on one thing at a time. */
export function startConcentration<T extends Pick<Tracked, "activeEffects">>(
    state: T,
    name: string,
    rounds?: number,
): T {
    const effect: Effect = {
        id: `concentration-${name}`,
        name,
        source: "concentration",
        modifiers: [],
        concentration: true,
        ...(rounds === undefined ? {} : { rounds }),
    };
    return { ...dropConcentration(state), activeEffects: [...dropConcentration(state).activeEffects, effect] };
}

export interface UsableSpell {
    id: string;
    name: string;
    level: number;
    attack: boolean;
    concentration: boolean;
    /** Slot levels the damage is known for. */
    slots: number[];
}

/** Cantrip damage grows at character levels 5, 11 and 17. */
export function cantripDice(dice: string, level: number): string {
    const factor = level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
    return dice.replace(/(\d*)d(\d+)/g, (_, n: string, f: string) => `${Number(n || "1") * factor}d${f}`);
}

const spellById = new Map(srd.spells.map((spell) => [spell.id, spell]));

/** Prepared spells (and cantrips) with an attack roll, damage or concentration, for the combat panel. */
export function usableSpells(character: Character): UsableSpell[] {
    return character.build.spells.flatMap((choice) => {
        if (choice.disabled || choice.srd === undefined) return [];
        if (choice.level > 0 && choice.prepared !== true && choice.alwaysPrepared !== true) return [];
        const spell = spellById.get(choice.srd);
        if (spell === undefined) return [];
        if (spell.attackType === null && spell.damage === null && !spell.concentration) return [];
        const bySlot = (spell.damage as { damage_at_slot_level?: Record<string, string> } | null)?.damage_at_slot_level;
        return [
            {
                id: spell.id,
                name: label(spell.name),
                level: spell.level,
                attack: spell.attackType !== null,
                concentration: spell.concentration,
                slots: Object.keys(bySlot ?? {})
                    .map(Number)
                    .sort((a, b) => a - b),
            },
        ];
    });
}

/** Damage of a spell cast with a slot of the given level (or as a cantrip at the character's level). */
export function spellDamage(spellId: string, slot: number, characterLevel: number): DamagePart[] {
    const spell = spellById.get(spellId);
    const damage = spell?.damage as
        | { damage_type?: { index: string }; damage_at_slot_level?: Record<string, string> }
        | null
        | undefined;
    if (spell === undefined || damage?.damage_at_slot_level === undefined) return [];
    const table = damage.damage_at_slot_level;
    const levels = Object.keys(table)
        .map(Number)
        .sort((a, b) => a - b);
    const at = levels.filter((level) => level <= slot).at(-1) ?? levels[0];
    if (at === undefined) return [];
    let dice = table[String(at)]!.replace(/\s+/g, "");
    // Higher slots: « The damage increases by 1d6 for each spell slot level above 3. »
    const upcast = /increases? by (\d+)d(\d+) for each (?:spell slot )?level above (\d+)/i.exec(
        spell.higherLevel?.en ?? "",
    );
    if (upcast !== null && slot > at && dice.endsWith(`d${upcast[2]}`)) {
        const extra = Number(upcast[1]) * (slot - Math.max(at, Number(upcast[3])));
        dice = dice.replace(/^(\d*)d/, (_, n: string) => `${Number(n || "1") + Math.max(0, extra)}d`);
    }
    return [
        {
            dice: spell.level === 0 ? cantripDice(dice, characterLevel) : dice,
            type: damage.damage_type?.index ?? "untyped",
        },
    ];
}

export const SAVE_ABILITIES: readonly Ability[] = ["str", "dex", "con", "int", "wis", "cha"];
