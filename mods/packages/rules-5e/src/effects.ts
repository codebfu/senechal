// Moteur d'effets : chaque effet (objet, sort, état, aptitude) porte des modificateurs sur des cibles hiérarchiques.
//
// Cibles :
// - nombres : `ac`, `speed`, `hp.max`, `hp.perLevel`, `ability.<carac>`, `spell.dc`, `spell.attack`,
//   `damage.<melee|ranged|spell>` ;
// - jets d20 : `d20.attack.<melee|ranged|spell>`, `d20.save.<carac>`, `d20.check.<carac>[.<compétence>|.initiative]`,
//   avec héritage : un modificateur sur `d20.check` s'applique à `d20.check.dex.stealth` ;
// - `attackedBy` : jets d'attaque contre la créature (avantage ou désavantage) ;
// - drapeaux : `flag.<nom>` (ex. `flag.jackOfAllTrades`, `flag.incapacitated`), `ac.formula` (formules de CA sans armure),
//   `defense.<resistance|immunity|vulnerability>` avec un type de dégâts en `text`.

import { type Ability, type Abilities, modifier } from "./abilities";

export type ModifierOp =
    | "add"
    | "set"
    | "atLeast"
    | "atMost"
    | "advantage"
    | "disadvantage"
    | "autoFail"
    | "autoSucceed"
    | "flag";

/** Valeur numérique, ou valeur dérivée du personnage : bonus de maîtrise, sa moitié, modificateur d'une caractéristique. */
export type ModifierValue = number | "prof" | "halfProf" | Ability;

export interface Modifier {
    target: string;
    op: ModifierOp;
    value?: ModifierValue;
    text?: string;
}

export interface Effect {
    id: string;
    name: string;
    source?: string;
    modifiers: Modifier[];
    concentration?: boolean;
    /** Durée restante en rounds, si l'effet en a une. */
    rounds?: number;
    disabled?: boolean;
}

export interface Context {
    abilities: Abilities;
    proficiency: number;
}

export function resolveValue(value: ModifierValue | undefined, context: Context): number {
    if (value === undefined) return 0;
    if (typeof value === "number") return value;
    if (value === "prof") return context.proficiency;
    if (value === "halfProf") return Math.floor(context.proficiency / 2);
    return modifier(context.abilities[value]);
}

/** Vrai si un modificateur sur `parent` s'applique à `target` (même cible ou cible plus précise). */
export function covers(parent: string, target: string): boolean {
    return parent === target || target.startsWith(`${parent}.`);
}

export function activeModifiers(effects: readonly Effect[]): Modifier[] {
    return effects.filter((effect) => !effect.disabled).flatMap((effect) => effect.modifiers);
}

export function modifiersFor(modifiers: readonly Modifier[], target: string): Modifier[] {
    return modifiers.filter((mod) => covers(mod.target, target));
}

export function hasFlag(modifiers: readonly Modifier[], name: string): boolean {
    return modifiers.some((mod) => mod.op === "flag" && mod.target === `flag.${name}`);
}

export function texts(modifiers: readonly Modifier[], target: string): string[] {
    return modifiers.filter((mod) => mod.target === target && mod.text !== undefined).map((mod) => mod.text!);
}

/**
 * Applique les modificateurs numériques d'une cible exacte, dans l'ordre : `set` remplace la valeur (le plus haut
 * l'emporte), `add`, puis `atLeast` (« passe à 19 si elle est inférieure ») et
 * `atMost`, puis la valeur imposée manuellement par le MJ ou le joueur, qui a toujours le dernier mot.
 */
export function resolveNumber(
    base: number,
    target: string,
    modifiers: readonly Modifier[],
    context: Context,
    overrides: Readonly<Record<string, number>> = {},
): number {
    const mods = modifiers.filter((mod) => mod.target === target);
    let value = base;
    const sets = mods.filter((mod) => mod.op === "set").map((mod) => resolveValue(mod.value, context));
    if (sets.length > 0) value = Math.max(...sets);
    for (const mod of mods) if (mod.op === "add") value += resolveValue(mod.value, context);
    for (const mod of mods) if (mod.op === "atLeast") value = Math.max(value, resolveValue(mod.value, context));
    for (const mod of mods) if (mod.op === "atMost") value = Math.min(value, resolveValue(mod.value, context));
    return overrides[target] ?? value;
}

export type RollMode = "normal" | "advantage" | "disadvantage";

export interface D20Test {
    bonus: number;
    mode: RollMode;
    autoFail: boolean;
    autoSucceed: boolean;
}

/** Combine avantage et désavantage : s'ils sont présents tous les deux, le jet est normal. */
export function combineModes(advantage: boolean, disadvantage: boolean): RollMode {
    if (advantage === disadvantage) return "normal";
    return advantage ? "advantage" : "disadvantage";
}

/** Résout un jet d20 : bonus fixe + modificateurs `add` hérités, mode du jet et réussite/échec automatique. */
export function d20Test(
    base: number,
    target: string,
    modifiers: readonly Modifier[],
    context: Context,
    overrides: Readonly<Record<string, number>> = {},
): D20Test {
    const mods = modifiersFor(modifiers, target);
    let bonus = base;
    for (const mod of mods) if (mod.op === "add") bonus += resolveValue(mod.value, context);
    return {
        bonus: overrides[target] ?? bonus,
        mode: combineModes(
            mods.some((mod) => mod.op === "advantage"),
            mods.some((mod) => mod.op === "disadvantage"),
        ),
        autoFail: mods.some((mod) => mod.op === "autoFail"),
        autoSucceed: mods.some((mod) => mod.op === "autoSucceed"),
    };
}
