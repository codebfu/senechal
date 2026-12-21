// Emplacements de sorts : table du lanceur complet, multiclassage (2024) et magie de pacte de l'Occultiste.

import { type Abilities, modifier } from "./abilities";
import { type ClassLevelInput, classRules } from "./classes";

/** Emplacements par niveau de lanceur (1 à 20), du 1er au 9e niveau de sort. */
const SLOTS: number[][] = [
    [2],
    [3],
    [4, 2],
    [4, 3],
    [4, 3, 2],
    [4, 3, 3],
    [4, 3, 3, 1],
    [4, 3, 3, 2],
    [4, 3, 3, 3, 1],
    [4, 3, 3, 3, 2],
    [4, 3, 3, 3, 2, 1],
    [4, 3, 3, 3, 2, 1],
    [4, 3, 3, 3, 2, 1, 1],
    [4, 3, 3, 3, 2, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 2, 1, 1, 1, 1],
    [4, 3, 3, 3, 3, 1, 1, 1, 1],
    [4, 3, 3, 3, 3, 2, 1, 1, 1],
    [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

/** Neuf entrées, une par niveau de sort. */
export function slotsForCasterLevel(casterLevel: number): number[] {
    const row = casterLevel < 1 ? [] : SLOTS[Math.min(casterLevel, 20) - 1]!;
    return Array.from({ length: 9 }, (_, i) => row[i] ?? 0);
}

/**
 * Niveau de lanceur. Une seule classe d'incantation : la table de sa classe (moitié ou tiers arrondi au supérieur).
 * Multiclassage 2024 : niveaux complets + moitié des Paladin/Rôdeur (arrondi supérieur) + tiers des sous-classes
 * au tiers (arrondi inférieur). La magie de pacte n'entre pas dans ce calcul.
 */
export function casterLevel(classes: readonly ClassLevelInput[]): number {
    const casters = classes
        .map((entry) => ({ entry, caster: classRules(entry).caster }))
        .filter(({ caster }) => caster !== null && caster !== "pact");
    if (casters.length === 1) {
        const { entry, caster } = casters[0]!;
        if (caster === "full") return entry.level;
        return Math.ceil(entry.level / (caster === "half" ? 2 : 3));
    }
    let total = 0;
    for (const { entry, caster } of casters) {
        if (caster === "full") total += entry.level;
        else if (caster === "half") total += Math.ceil(entry.level / 2);
        else total += Math.floor(entry.level / 3);
    }
    return total;
}

export function spellSlots(classes: readonly ClassLevelInput[]): number[] {
    return slotsForCasterLevel(casterLevel(classes));
}

export interface PactSlots {
    count: number;
    level: number;
}

export function pactSlots(warlockLevel: number): PactSlots {
    if (warlockLevel < 1) return { count: 0, level: 0 };
    const count = warlockLevel === 1 ? 1 : warlockLevel < 11 ? 2 : warlockLevel < 17 ? 3 : 4;
    return { count, level: Math.min(5, Math.ceil(warlockLevel / 2)) };
}

export interface SpellcastingStats {
    classId: string;
    ability: string;
    dc: number;
    attack: number;
}

/** DD de sauvegarde (8 + maîtrise + modificateur) et bonus d'attaque des sorts, par classe d'incantation. */
export function spellcastingStats(
    classes: readonly ClassLevelInput[],
    abilities: Abilities,
    proficiency: number,
): SpellcastingStats[] {
    return classes.flatMap((entry) => {
        const ability = classRules(entry).spellAbility;
        if (ability === null || classRules(entry).caster === null) return [];
        const mod = modifier(abilities[ability]);
        return [{ classId: entry.id, ability, dc: 8 + proficiency + mod, attack: proficiency + mod }];
    });
}
