// Calcul de la fiche dérivée d'un personnage : tout ce qui se déduit des caractéristiques, des classes,
// de l'équipement porté et des effets actifs. Les valeurs imposées (`overrides`) priment toujours.

import {
    ABILITIES,
    type Abilities,
    type Ability,
    type Proficiency,
    type Skill,
    SKILLS,
    modifier,
    proficiencyBonus,
} from "./abilities";
import { type ClassLevelInput, classRules, totalLevel } from "./classes";
import { type Condition, conditionEffects } from "./conditions";
import {
    type Context,
    type D20Test,
    type Effect,
    type Modifier,
    activeModifiers,
    d20Test,
    hasFlag,
    resolveNumber,
    texts,
} from "./effects";
import { type PactSlots, type SpellcastingStats, pactSlots, spellSlots, spellcastingStats } from "./spellcasting";

export type ArmorType = "light" | "medium" | "heavy";

export interface Armor {
    base: number;
    type: ArmorType;
    bonus?: number;
    strMinimum?: number;
    stealthDisadvantage?: boolean;
}

export interface CharacterInput {
    abilities: Abilities;
    classes: ClassLevelInput[];
    /** Maîtrises de sauvegarde ; par défaut celles de la première classe. */
    saves?: Ability[];
    skills?: Partial<Record<Skill, Proficiency>>;
    armor?: Armor | null;
    shield?: { bonus?: number } | null;
    /** Faux si le personnage porte une armure qu'il ne maîtrise pas. */
    armorProficient?: boolean;
    /** Vitesse de base en mètres (espèce). */
    speed?: number;
    /** Points de vie gagnés aux niveaux après le premier (jet ou moyenne), dans l'ordre de montée de niveau. */
    hpRolls?: number[];
    effects?: Effect[];
    conditions?: Condition[];
    exhaustion?: number;
    overrides?: Record<string, number>;
}

export interface Sheet {
    level: number;
    proficiency: number;
    abilities: Record<Ability, { score: number; modifier: number }>;
    saves: Record<Ability, D20Test & { proficient: boolean }>;
    checks: Record<Ability, D20Test>;
    skills: Record<Skill, D20Test & { proficiency: number }>;
    passive: { perception: number; insight: number; investigation: number };
    initiative: D20Test;
    ac: number;
    speed: number;
    hpMax: number;
    hitDice: Record<number, number>;
    spellSlots: number[];
    pact: PactSlots;
    spellcasting: SpellcastingStats[];
    attackedBy: D20Test["mode"];
    resistances: string[];
    immunities: string[];
    vulnerabilities: string[];
    flags: string[];
    modifiers: Modifier[];
}

const UNARMORED = "10+dex";

/** Formule de CA sans armure, ex. « 10+dex+con » (Barbare) ou « 10+dex+wis!shield » (Moine, interdit avec bouclier). */
export function formulaAc(formula: string, abilities: Abilities, hasShield: boolean): number | null {
    const [expression, restriction] = formula.split("!");
    if (restriction === "shield" && hasShield) return null;
    return expression!.split("+").reduce((sum, term) => {
        const value = Number(term);
        return sum + (Number.isNaN(value) ? modifier(abilities[term as Ability]) : value);
    }, 0);
}

export function armorAc(armor: Armor, dex: number): number {
    const dexBonus = armor.type === "light" ? dex : armor.type === "medium" ? Math.min(dex, 2) : 0;
    return armor.base + dexBonus + (armor.bonus ?? 0);
}

function averageHp(hitDie: number): number {
    return hitDie / 2 + 1;
}

/** Points de vie maximum : dé de vie maximal au niveau 1, puis jets ou moyennes, + Con par niveau (au moins 1 par niveau). */
export function maxHitPoints(
    classes: readonly ClassLevelInput[],
    con: number,
    rolls: readonly number[] = [],
    perLevel = 0,
): number {
    const dice = classes.flatMap((entry) => Array.from({ length: entry.level }, () => classRules(entry).hitDie));
    if (dice.length === 0) return 0;
    const conMod = modifier(con);
    return dice.reduce((total, die, index) => {
        const gain = index === 0 ? die : (rolls[index - 1] ?? averageHp(die));
        return total + Math.max(1, gain + conMod) + perLevel;
    }, 0);
}

export function hitDice(classes: readonly ClassLevelInput[]): Record<number, number> {
    const pools: Record<number, number> = {};
    for (const entry of classes) {
        const die = classRules(entry).hitDie;
        pools[die] = (pools[die] ?? 0) + entry.level;
    }
    return pools;
}

export function computeSheet(input: CharacterInput): Sheet {
    const overrides = input.overrides ?? {};
    const level = totalLevel(input.classes);
    const proficiency = overrides.proficiency ?? proficiencyBonus(level);
    const effects = [...(input.effects ?? []), ...conditionEffects(input.conditions ?? [], input.exhaustion ?? 0)];
    const modifiers = activeModifiers(effects);

    // Armure non maîtrisée : désavantage aux jets de For et Dex.
    if (input.armor && input.armorProficient === false) {
        for (const ability of ["str", "dex"] as const) {
            modifiers.push(
                { target: `d20.save.${ability}`, op: "disadvantage" },
                { target: `d20.check.${ability}`, op: "disadvantage" },
            );
        }
        modifiers.push(
            { target: "d20.attack.melee", op: "disadvantage" },
            { target: "d20.attack.ranged", op: "disadvantage" },
        );
        modifiers.push({ target: "flag.cannotCast", op: "flag" });
    }
    if (input.armor?.stealthDisadvantage) modifiers.push({ target: "d20.check.dex.stealth", op: "disadvantage" });

    const baseContext: Context = { abilities: input.abilities, proficiency };
    const abilities = Object.fromEntries(
        ABILITIES.map((ability) => [
            ability,
            resolveNumber(input.abilities[ability], `ability.${ability}`, modifiers, baseContext, overrides),
        ]),
    ) as Abilities;
    const context: Context = { abilities, proficiency };
    const mod = (ability: Ability): number => modifier(abilities[ability]);
    const jack = hasFlag(modifiers, "jackOfAllTrades") ? Math.floor(proficiency / 2) : 0;

    const saveProficiencies = new Set(input.saves ?? (input.classes[0] ? classRules(input.classes[0]).saves : []));
    const saves = Object.fromEntries(
        ABILITIES.map((ability) => {
            const proficient = saveProficiencies.has(ability);
            const test = d20Test(
                mod(ability) + (proficient ? proficiency : 0),
                `d20.save.${ability}`,
                modifiers,
                context,
                overrides,
            );
            return [ability, { ...test, proficient }];
        }),
    ) as Sheet["saves"];
    const checks = Object.fromEntries(
        ABILITIES.map((ability) => [
            ability,
            d20Test(mod(ability) + jack, `d20.check.${ability}`, modifiers, context, overrides),
        ]),
    ) as Sheet["checks"];
    const skills = Object.fromEntries(
        (Object.keys(SKILLS) as Skill[]).map((skill) => {
            const ability = SKILLS[skill];
            const level = input.skills?.[skill] ?? 0;
            const bonus = level > 0 ? level * proficiency : jack;
            return [
                skill,
                {
                    ...d20Test(mod(ability) + bonus, `d20.check.${ability}.${skill}`, modifiers, context, overrides),
                    proficiency: level,
                },
            ];
        }),
    ) as Sheet["skills"];
    const passive = (skill: Skill): number => {
        const test = skills[skill];
        const base = 10 + test.bonus + (test.mode === "advantage" ? 5 : test.mode === "disadvantage" ? -5 : 0);
        return overrides[`passive.${skill}`] ?? base;
    };

    const initiative = d20Test(mod("dex") + jack, "d20.check.dex.initiative", modifiers, context, overrides);

    const hasShield = input.shield !== undefined && input.shield !== null;
    let baseAc: number;
    if (input.armor) baseAc = armorAc(input.armor, mod("dex"));
    else {
        const formulas = [UNARMORED, ...texts(modifiers, "ac.formula")];
        baseAc = Math.max(...formulas.map((formula) => formulaAc(formula, abilities, hasShield) ?? 0));
    }
    if (hasShield) baseAc += 2 + (input.shield?.bonus ?? 0);
    const ac = resolveNumber(baseAc, "ac", modifiers, context, overrides);

    let baseSpeed = input.speed ?? 9;
    if (input.armor?.type === "heavy" && input.armor.strMinimum !== undefined && abilities.str < input.armor.strMinimum)
        baseSpeed -= 3;
    const speed = Math.max(0, resolveNumber(baseSpeed, "speed", modifiers, context, overrides));

    const perLevel = resolveNumber(0, "hp.perLevel", modifiers, context);
    const hpMax = resolveNumber(
        maxHitPoints(input.classes, abilities.con, input.hpRolls, perLevel),
        "hp.max",
        modifiers,
        context,
        overrides,
    );

    const warlock = input.classes.find((entry) => classRules(entry).caster === "pact");
    const spellcasting = spellcastingStats(input.classes, abilities, proficiency).map((stats) => ({
        ...stats,
        dc: resolveNumber(stats.dc, "spell.dc", modifiers, context, overrides),
        attack: resolveNumber(stats.attack, "spell.attack", modifiers, context, overrides),
    }));

    return {
        level,
        proficiency,
        abilities: Object.fromEntries(
            ABILITIES.map((ability) => [ability, { score: abilities[ability], modifier: mod(ability) }]),
        ) as Sheet["abilities"],
        saves,
        checks,
        skills,
        passive: {
            perception: passive("perception"),
            insight: passive("insight"),
            investigation: passive("investigation"),
        },
        initiative,
        ac,
        speed,
        hpMax,
        hitDice: hitDice(input.classes),
        spellSlots: spellSlots(input.classes),
        pact: pactSlots(warlock?.level ?? 0),
        spellcasting,
        attackedBy: d20Test(0, "attackedBy", modifiers, context).mode,
        resistances: texts(modifiers, "defense.resistance"),
        immunities: texts(modifiers, "defense.immunity"),
        vulnerabilities: texts(modifiers, "defense.vulnerability"),
        flags: [
            ...new Set(
                modifiers.filter((m) => m.op === "flag" && m.target.startsWith("flag.")).map((m) => m.target.slice(5)),
            ),
        ],
        modifiers,
    };
}
