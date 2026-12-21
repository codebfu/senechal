// Libellés français tirés du SRD (traduction officielle).
import { ABILITIES, CONDITIONS, type Condition, SKILLS, type Skill } from "@senechal/rules-5e";
import { srd } from "@senechal/srd-data";

export const terms = srd.terms;
export const abilityList = ABILITIES.map((id) => ({
    id,
    name: terms.abilities[id],
    short: terms.abilityAbbreviations[id],
}));
export const skillList = (Object.keys(SKILLS) as Skill[])
    .map((id) => ({ id, name: terms.skills[id] ?? id, ability: SKILLS[id] }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
export const conditionList = CONDITIONS.filter((id) => id !== "exhaustion").map((id) => ({
    id: id as Condition,
    name: terms.conditions[id] ?? id,
}));

export function className(id: string): string {
    return terms.classes[id] ?? id;
}

export function damageType(id: string): string {
    return terms.damageTypes[id] ?? id;
}

export function meters(value: number): string {
    return `${String(value).replace(".", ",")} m`;
}

export const ORDINALS = [
    "Sorts mineurs",
    "1er niveau",
    "2e niveau",
    "3e niveau",
    "4e niveau",
    "5e niveau",
    "6e niveau",
    "7e niveau",
    "8e niveau",
    "9e niveau",
];
