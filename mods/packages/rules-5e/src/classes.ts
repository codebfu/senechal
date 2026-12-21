// Règles de base des 12 classes du SRD 5.2.1 nécessaires aux calculs (dé de vie, incantation, défense sans armure).

import type { Ability } from "./abilities";

export type CasterType = "full" | "half" | "third" | "pact";

export interface ClassRules {
    hitDie: number;
    saves: [Ability, Ability];
    caster: CasterType | null;
    spellAbility: Ability | null;
}

export const CLASSES: Record<string, ClassRules> = {
    barbarian: { hitDie: 12, saves: ["str", "con"], caster: null, spellAbility: null },
    bard: { hitDie: 8, saves: ["dex", "cha"], caster: "full", spellAbility: "cha" },
    cleric: { hitDie: 8, saves: ["wis", "cha"], caster: "full", spellAbility: "wis" },
    druid: { hitDie: 8, saves: ["int", "wis"], caster: "full", spellAbility: "wis" },
    fighter: { hitDie: 10, saves: ["str", "con"], caster: null, spellAbility: null },
    monk: { hitDie: 8, saves: ["str", "dex"], caster: null, spellAbility: null },
    paladin: { hitDie: 10, saves: ["wis", "cha"], caster: "half", spellAbility: "cha" },
    ranger: { hitDie: 10, saves: ["str", "dex"], caster: "half", spellAbility: "wis" },
    rogue: { hitDie: 8, saves: ["dex", "int"], caster: null, spellAbility: null },
    sorcerer: { hitDie: 6, saves: ["con", "cha"], caster: "full", spellAbility: "cha" },
    warlock: { hitDie: 8, saves: ["wis", "cha"], caster: "pact", spellAbility: "cha" },
    wizard: { hitDie: 6, saves: ["int", "wis"], caster: "full", spellAbility: "int" },
};

/** Sous-classes lanceuses de sorts au tiers (hors SRD, gardées pour les personnages importés). */
export const THIRD_CASTER_SUBCLASSES: Record<string, Ability> = { "eldritch-knight": "int", "arcane-trickster": "int" };

export interface ClassLevelInput {
    id: string;
    level: number;
    subclass?: string;
    /** Pour une classe hors SRD : règles fournies explicitement. */
    rules?: ClassRules;
}

export function classRules(entry: ClassLevelInput): ClassRules {
    const rules = entry.rules ?? CLASSES[entry.id];
    if (rules === undefined) throw new Error(`Classe inconnue : ${entry.id}`);
    const third = entry.subclass === undefined ? undefined : THIRD_CASTER_SUBCLASSES[entry.subclass];
    if (rules.caster === null && third !== undefined && entry.level >= 3)
        return { ...rules, caster: "third", spellAbility: third };
    return rules;
}

export function totalLevel(classes: readonly ClassLevelInput[]): number {
    return classes.reduce((sum, entry) => sum + entry.level, 0);
}
