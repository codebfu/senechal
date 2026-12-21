// Identifiants numériques d'AideDD (déduits des fichiers exportés, pour l'interopérabilité uniquement).

import type { Skill } from "@senechal/rules-5e";

/** Classes : ordre alphabétique anglais, à partir de 1 (11 = Occultiste). */
export const CLASS_IDS = [
    "barbarian",
    "bard",
    "cleric",
    "druid",
    "fighter",
    "monk",
    "paladin",
    "ranger",
    "rogue",
    "sorcerer",
    "warlock",
    "wizard",
];

export function classFromId(value: string | undefined): string | null {
    const index = Number(value);
    return Number.isInteger(index) && index >= 1 && index <= CLASS_IDS.length ? CLASS_IDS[index - 1]! : null;
}

export function classToId(classId: string): string {
    return String(CLASS_IDS.indexOf(classId) + 1);
}

/** Compétences : ordre alphabétique anglais, à partir de 0 (6 = Perspicacité, 14 = Religion pour l'Acolyte). */
export const SKILL_IDS: Skill[] = [
    "acrobatics",
    "animal-handling",
    "arcana",
    "athletics",
    "deception",
    "history",
    "insight",
    "intimidation",
    "investigation",
    "medicine",
    "nature",
    "perception",
    "performance",
    "persuasion",
    "religion",
    "sleight-of-hand",
    "stealth",
    "survival",
];
