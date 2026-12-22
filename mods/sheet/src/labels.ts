// Libellés français tirés du SRD (traduction officielle).
import { ABILITIES, CONDITIONS, type Condition, type ModifierOp, SKILLS, type Skill } from "@senechal/rules-5e";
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

// Targets and operations offered when an effect is written by hand (sheet, homebrew content).
export const effectTargets = [
    { id: "ac", label: "Classe d'armure" },
    { id: "speed", label: "Vitesse (m)" },
    { id: "hp.max", label: "PV maximum" },
    { id: "d20", label: "Tous les jets d20" },
    { id: "d20.attack", label: "Jets d'attaque" },
    { id: "d20.save", label: "Toutes les sauvegardes" },
    { id: "d20.check", label: "Tous les tests" },
    { id: "d20.check.dex.initiative", label: "Initiative" },
    { id: "spell.dc", label: "DD des sorts" },
    { id: "spell.attack", label: "Attaque des sorts" },
    ...abilityList.map((ability) => ({ id: `ability.${ability.id}`, label: `Valeur de ${ability.name}` })),
    ...abilityList.map((ability) => ({ id: `d20.save.${ability.id}`, label: `Sauvegarde de ${ability.name}` })),
    ...skillList.map((skill) => ({ id: `d20.check.${skill.ability}.${skill.id}`, label: skill.name })),
];
export const effectOps: { id: ModifierOp; label: string }[] = [
    { id: "add", label: "ajoute" },
    { id: "set", label: "fixe à" },
    { id: "atLeast", label: "au moins" },
    { id: "advantage", label: "avantage" },
    { id: "disadvantage", label: "désavantage" },
];
