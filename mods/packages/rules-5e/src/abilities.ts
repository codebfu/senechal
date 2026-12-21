// Caractéristiques, bonus de maîtrise et compétences (SRD 5.2.1, « Comment jouer »).

export const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type Ability = (typeof ABILITIES)[number];
export type Abilities = Record<Ability, number>;

export const SKILLS = {
    acrobatics: "dex",
    "animal-handling": "wis",
    arcana: "int",
    athletics: "str",
    deception: "cha",
    history: "int",
    insight: "wis",
    intimidation: "cha",
    investigation: "int",
    medicine: "wis",
    nature: "int",
    perception: "wis",
    performance: "cha",
    persuasion: "cha",
    religion: "int",
    "sleight-of-hand": "dex",
    stealth: "dex",
    survival: "wis",
} as const satisfies Record<string, Ability>;
export type Skill = keyof typeof SKILLS;

/** Niveau de maîtrise : 0 aucune, 1 maîtrise, 2 expertise. */
export type Proficiency = 0 | 1 | 2;

export function modifier(score: number): number {
    return Math.floor((score - 10) / 2);
}

/** Bonus de maîtrise selon le niveau total du personnage (ou le FP d'une créature, voir `crProficiency`). */
export function proficiencyBonus(level: number): number {
    if (level < 1) return 2;
    return 2 + Math.floor((Math.min(level, 20) - 1) / 4);
}

/** Bonus de maîtrise d'une créature selon son facteur de puissance. */
export function crProficiency(cr: number): number {
    return cr < 5 ? 2 : 2 + Math.floor((cr - 1) / 4);
}

export function formatBonus(value: number): string {
    return value >= 0 ? `+${value}` : `−${-value}`;
}
