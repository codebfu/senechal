// Création guidée et montée de niveau (règles 2024) : génération des caractéristiques, historique,
// prérequis de multiclassage et gain de PV.

import {
    ABILITIES,
    type Abilities,
    type Ability,
    CLASSES,
    SKILLS,
    type Skill,
    modifier,
} from "@senechal/rules-5e";
import { srd } from "@senechal/srd-data";

import type { CharacterBuild } from "./model";

function levelOf(build: CharacterBuild): number {
    return build.classes.reduce((sum, entry) => sum + entry.level, 0);
}

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

/** Coût de l'achat de points (27 points, valeurs de 8 à 15). */
export const POINT_BUY_COST: Record<number, number> = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const POINT_BUY_BUDGET = 27;

export function pointBuyCost(scores: Abilities): number | null {
    let total = 0;
    for (const ability of ABILITIES) {
        const cost = POINT_BUY_COST[scores[ability]];
        if (cost === undefined) return null;
        total += cost;
    }
    return total;
}

export function isStandardArray(scores: Abilities): boolean {
    return [...ABILITIES.map((ability) => scores[ability])].sort((a, b) => b - a).join() === STANDARD_ARRAY.join();
}

/** 4d6 en gardant les 3 meilleurs, à partir de quatre résultats de d6. */
export function fourD6DropLowest(dice: readonly number[]): number {
    return [...dice]
        .sort((a, b) => b - a)
        .slice(0, 3)
        .reduce((sum, value) => sum + value, 0);
}

export interface BackgroundInfo {
    abilities: Ability[];
    feat: string | null;
    skills: Skill[];
    tools: string[];
}

export function backgroundInfo(backgroundId: string): BackgroundInfo | null {
    const background = srd.backgrounds.find((entry) => entry.id === backgroundId);
    if (background === undefined) return null;
    const data = background.data as {
        ability_scores?: { index: Ability }[];
        feat?: { index: string };
        proficiencies?: { index: string }[];
    };
    const proficiencies = data.proficiencies ?? [];
    return {
        abilities: (data.ability_scores ?? []).map((score) => score.index),
        feat: data.feat?.index ?? null,
        skills: proficiencies
            .filter((p) => p.index.startsWith("skill-"))
            .map((p) => p.index.slice(6) as Skill)
            .filter((skill) => skill in SKILLS),
        tools: proficiencies.filter((p) => p.index.startsWith("tool-")).map((p) => p.index.slice(5)),
    };
}

/** Bonus d'historique 2024 : +2 / +1 ou +1 / +1 / +1, sur les trois caractéristiques de l'historique. */
export function validBackgroundBonus(backgroundId: string, bonus: Partial<Abilities>): boolean {
    const info = backgroundInfo(backgroundId);
    if (info === null) return false;
    const entries = Object.entries(bonus).filter(([, value]) => value);
    if (entries.some(([ability]) => !info.abilities.includes(ability as Ability))) return false;
    const values = entries.map(([, value]) => value!).sort();
    return values.join() === "1,2" || values.join() === "1,1,1";
}

/** Applique un historique du SRD : bonus choisi, don d'origine, compétences et outils. */
export function applyBackground(
    build: CharacterBuild,
    backgroundId: string,
    bonus: Partial<Abilities>,
): CharacterBuild {
    const info = backgroundInfo(backgroundId);
    if (info === null) throw new Error(`Historique inconnu : ${backgroundId}`);
    if (!validBackgroundBonus(backgroundId, bonus))
        throw new Error("Bonus d'historique invalide : +2/+1 ou +1/+1/+1 sur les caractéristiques de l'historique");
    const background = srd.backgrounds.find((entry) => entry.id === backgroundId)!;
    const skills = { ...build.skills };
    for (const skill of info.skills) skills[skill] = Math.max(skills[skill] ?? 0, 1) as 1 | 2;
    const featName = info.feat ? (srd.feats.find((feat) => feat.id === info.feat)?.name.fr ?? info.feat) : null;
    const feats = build.feats.filter((feat) => feat.srd !== info.feat);
    if (info.feat && featName) feats.unshift({ name: featName, srd: info.feat });
    return {
        ...build,
        background: { name: background.name.fr ?? background.id, srd: backgroundId },
        backgroundBonus: bonus,
        skills,
        feats,
        tools: [...new Set([...build.tools, ...info.tools])],
    };
}

export function abilityTotal(build: CharacterBuild, ability: Ability): number {
    return Math.min(
        20,
        build.baseAbilities[ability] + (build.backgroundBonus[ability] ?? 0) + (build.abilityIncreases[ability] ?? 0),
    );
}

/** Prérequis de multiclassage 2024 : 13 dans la caractéristique principale de la classe actuelle et de la nouvelle. */
export function multiclassProblems(build: CharacterBuild, classId: string): string[] {
    const ids = [...new Set([...build.classes.map((entry) => entry.id), classId])];
    if (build.classes.length === 0 || build.classes.some((entry) => entry.id === classId)) return [];
    const problems: string[] = [];
    for (const id of ids) {
        const klass = srd.classes.find((entry) => entry.id === id);
        const multiclassing = klass?.multiclassing as
            | {
                  prerequisites?: { ability_score: { index: Ability }; minimum_score: number }[];
                  prerequisite_options?: {
                      from: { options: { ability_score: { index: Ability }; minimum_score: number }[] };
                  };
              }
            | undefined;
        const all = multiclassing?.prerequisites ?? [];
        const any = multiclassing?.prerequisite_options?.from.options ?? [];
        const name = klass?.name.fr ?? id;
        for (const rule of all) {
            if (abilityTotal(build, rule.ability_score.index) < rule.minimum_score) {
                problems.push(
                    `${name} : ${srd.terms.abilities[rule.ability_score.index]} ${rule.minimum_score} requise`,
                );
            }
        }
        if (
            any.length > 0 &&
            !any.some((rule) => abilityTotal(build, rule.ability_score.index) >= rule.minimum_score)
        ) {
            problems.push(
                `${name} : ${any.map((rule) => `${srd.terms.abilities[rule.ability_score.index]} ${rule.minimum_score}`).join(" ou ")} requise`,
            );
        }
    }
    return problems;
}

export type HpChoice = { kind: "average" } | { kind: "roll"; value: number };

/** Gain de PV d'un niveau (hors Constitution) : moyenne arrondie au supérieur, ou résultat du dé. */
export function hpGain(classId: string, choice: HpChoice): number {
    const die = CLASSES[classId]?.hitDie;
    if (die === undefined) throw new Error(`Classe inconnue : ${classId}`);
    if (choice.kind === "average") return die / 2 + 1;
    if (choice.value < 1 || choice.value > die) throw new Error(`Résultat impossible sur un d${die} : ${choice.value}`);
    return choice.value;
}

export interface LevelUpInfo {
    level: number;
    classLevel: number;
    features: { id: string; name: string }[];
    subclassChoice: boolean;
    abilityScoreImprovement: boolean;
    epicBoon: boolean;
}

/** Ce qu'apporte le prochain niveau dans une classe (aptitudes, choix de sous-classe, amélioration ou don épique). */
export function nextLevelInfo(build: CharacterBuild, classId: string): LevelUpInfo {
    const classLevel = (build.classes.find((entry) => entry.id === classId)?.level ?? 0) + 1;
    const klass = srd.classes.find((entry) => entry.id === classId);
    const row = klass?.levels.find((level) => level.level === classLevel);
    const features = (row?.features ?? []).map((id) => ({
        id,
        name: srd.features.find((feature) => feature.id === id)?.name.fr ?? id,
    }));
    return {
        level: levelOf(build) + 1,
        classLevel,
        features,
        subclassChoice: classLevel === 3,
        abilityScoreImprovement: features.some((feature) => feature.id.endsWith("ability-score-improvement")),
        epicBoon: classLevel === 19,
    };
}

export function levelUp(build: CharacterBuild, classId: string, hp: HpChoice): CharacterBuild {
    if (levelOf(build) >= 20) throw new Error("Niveau 20 atteint");
    const problems = multiclassProblems(build, classId);
    if (problems.length > 0) throw new Error(problems.join(" ; "));
    const exists = build.classes.some((entry) => entry.id === classId);
    const classes = exists
        ? build.classes.map((entry) => (entry.id === classId ? { ...entry, level: entry.level + 1 } : entry))
        : [...build.classes, { id: classId, level: 1 }];
    if (build.classes.length === 0) return { ...build, classes };
    return { ...build, classes, hpRolls: [...build.hpRolls, hpGain(classId, hp)] };
}

/** Modificateur de Constitution appliqué aux PV, rappelé dans l'interface de montée de niveau. */
export function conHpBonus(build: CharacterBuild): number {
    return modifier(abilityTotal(build, "con"));
}
