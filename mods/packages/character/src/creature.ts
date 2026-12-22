// Creature tokens: a link to an SRD monster plus its play state (HP, conditions, effects).
// Monsters are evaluated with the same effect engine as characters, so conditions change their rolls too.

import {
    ABILITIES,
    type Abilities,
    type Ability,
    type Condition,
    type D20Test,
    type Defenses,
    type Effect,
    type HitPoints,
    type Modifier,
    type RollMode,
    activeModifiers,
    combineModes,
    conditionEffects,
    d20Test,
    modifier,
    modifiersFor,
    resolveNumber,
} from "@senechal/rules-5e";
import { type Monster, type MonsterAction, label } from "@senechal/srd-data";

import { monsterData } from "./content";

export interface Creature {
    version: 1;
    /** SRD monster id, `null` for a creature typed in by hand. */
    monster: string | null;
    name: string;
    hp: HitPoints;
    conditions: Condition[];
    exhaustion: number;
    activeEffects: Effect[];
    /** Remaining rounds of timed conditions, decremented at the end of the creature's turn. */
    conditionRounds?: Partial<Record<Condition, number>>;
    /** Copy of a homebrew stat block, so the creature survives the deletion of the homebrew entry. */
    statBlock?: Monster;
    /** Values typed in by the DM for a creature without SRD data (or to override it). */
    custom?: { ac?: number; abilities?: Partial<Abilities>; initiative?: number };
}

export interface DamagePart {
    dice: string;
    type: string;
    /** Clause of the stat block when the part only applies sometimes (« if the attack roll had Advantage »). */
    condition?: string;
}

export interface CreatureAction {
    id: string;
    name: string;
    text: string;
    group: "actions" | "bonusActions" | "reactions" | "legendaryActions";
    attackBonus: number | null;
    damage: DamagePart[];
    save: { ability: Ability; dc: number; half: boolean } | null;
}

export interface EvaluatedCreature {
    name: string;
    ac: number;
    abilities: Abilities;
    saves: Record<Ability, D20Test>;
    initiative: D20Test;
    attack: D20Test;
    attackedBy: RollMode;
    defenses: Defenses;
    conditionImmunities: string[];
    actions: CreatureAction[];
    modifiers: Modifier[];
    proficiency: number;
}

export function findMonster(id: string | null): Monster | undefined {
    return monsterData(id);
}

export function newCreature(monster: Monster, name = label(monster.name)): Creature {
    return {
        ...(monster.id.startsWith("hb-") ? { statBlock: monster } : {}),
        version: 1,
        monster: monster.id,
        name,
        hp: { current: monster.hp, max: monster.hp, temp: 0 },
        conditions: [],
        exhaustion: 0,
        activeEffects: [],
    };
}

/**
 * Finds the parts of a stat block's damage that only apply sometimes: an alternative (« or 18 (4d6 + 4) ») or a part
 * followed by a condition (« plus 2 (1d4) Slashing damage if the attack roll had Advantage »).
 */
export function damageConditions(text: string, parts: readonly DamagePart[]): (string | undefined)[] {
    let cursor = 0;
    return parts.map((part, index) => {
        const pattern = new RegExp(`\\(${part.dice.replace(/([+-])/g, "\\s*\\$1\\s*")}\\)`, "i");
        const found = pattern.exec(text.slice(cursor));
        if (found === null) return undefined;
        const start = cursor + found.index;
        cursor = start + found[0].length;
        if (index === 0) return undefined;
        const next = text.indexOf("(", cursor);
        const stop = [next, text.indexOf(".", cursor)].filter((position) => position >= 0);
        const clause = text.slice(start, stop.length > 0 ? Math.min(...stop) : undefined);
        const before = text.slice(Math.max(0, start - 16), start);
        if (/\bif\b/i.test(clause) || /\bor\s+\d+\s*$/i.test(before)) return clause.replace(/^\([^)]*\)\s*/, "").trim();
        return undefined;
    });
}

function toAction(action: MonsterAction, group: CreatureAction["group"], index: number): CreatureAction {
    const parts = (action.damage ?? []).flatMap((part) =>
        part.damage_dice === undefined
            ? []
            : [{ dice: part.damage_dice.replace(/\s+/g, ""), type: part.damage_type?.index ?? "untyped" }],
    );
    const conditions = damageConditions(action.text.en ?? "", parts);
    const damage = parts.map((part, position) =>
        conditions[position] === undefined ? part : { ...part, condition: conditions[position] },
    );
    const ability = action.dc?.dc_type.index as Ability | undefined;
    return {
        id: `${group}-${index}`,
        name: label(action.name),
        text: label(action.text),
        group,
        attackBonus: action.attackBonus,
        damage,
        save:
            action.dc === null || ability === undefined || !ABILITIES.includes(ability)
                ? null
                : { ability, dc: action.dc.dc_value, half: action.dc.success_type === "half" },
    };
}

/** Actions that can be automated: an attack roll, a saving throw or damage. */
export function monsterActions(monster: Monster): CreatureAction[] {
    const groups = ["actions", "bonusActions", "reactions", "legendaryActions"] as const;
    return groups.flatMap((group) =>
        (monster.sections[group] ?? [])
            .map((action, index) => toAction(action, group, index))
            .filter((action) => action.attackBonus !== null || action.save !== null || action.damage.length > 0),
    );
}

/** Proficiency bonus by challenge rating, when the stat block doesn't give it. */
export function proficiencyForCr(cr: number): number {
    return Math.max(2, Math.floor((Math.max(cr, 1) - 1) / 4) + 2);
}

export function evaluateCreature(
    creature: Creature,
    monster = findMonster(creature.monster) ?? creature.statBlock,
): EvaluatedCreature {
    const abilities = {
        ...(monster?.abilities ?? { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }),
        ...creature.custom?.abilities,
    } as Abilities;
    const proficiency = monster?.proficiencyBonus ?? proficiencyForCr(monster?.cr ?? 0);
    const effects = [...conditionEffects(creature.conditions, creature.exhaustion), ...creature.activeEffects];
    const modifiers = activeModifiers(effects);
    const context = { abilities, proficiency };

    const saves = Object.fromEntries(
        ABILITIES.map((ability) => [
            ability,
            d20Test(
                monster?.saves?.[ability] ?? modifier(abilities[ability]),
                `d20.save.${ability}`,
                modifiers,
                context,
            ),
        ]),
    ) as Record<Ability, D20Test>;
    const initiativeBase = creature.custom?.initiative ?? monster?.initiative ?? modifier(abilities.dex);
    const attackedBy = modifiersFor(modifiers, "attackedBy");

    const textOf = (target: string): string[] =>
        modifiers.filter((mod) => mod.target === target && mod.text !== undefined).map((mod) => mod.text!);

    return {
        name: creature.name,
        ac: resolveNumber(creature.custom?.ac ?? monster?.ac ?? 10, "ac", modifiers, context),
        abilities,
        saves,
        initiative: d20Test(initiativeBase, "d20.check.dex.initiative", modifiers, context),
        attack: d20Test(0, "d20.attack.weapon", modifiers, context),
        attackedBy: combineModes(
            attackedBy.some((mod) => mod.op === "advantage"),
            attackedBy.some((mod) => mod.op === "disadvantage"),
        ),
        defenses: {
            resistances: [...(monster?.resistances ?? []), ...textOf("defense.resistance")],
            immunities: [...(monster?.immunities ?? []), ...textOf("defense.immunity")],
            vulnerabilities: [...(monster?.vulnerabilities ?? []), ...textOf("defense.vulnerability")],
        },
        conditionImmunities: monster?.conditionImmunities ?? [],
        actions: monster === undefined ? [] : monsterActions(monster),
        modifiers,
        proficiency,
    };
}
