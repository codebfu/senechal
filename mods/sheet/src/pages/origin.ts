// Data shown by the paper sheet that the rules engine does not compute: class features, species traits, feats,
// equipment training and size, read from the SRD 5.2.1.
import type { CharacterBuild } from "@senechal/character";
import { srd } from "@senechal/srd-data";

import { terms } from "../labels";

export interface Entry {
    name: string;
    /** Compendium entry of the SRD mod, e.g. `feature.barbarian-rage`. */
    rule?: string;
    detail?: string;
}

const speciesById = new Map(srd.species.map((species) => [species.id, species]));
const classById = new Map(srd.classes.map((klass) => [klass.id, klass]));
const featById = new Map(srd.feats.map((feat) => [feat.id, feat]));

/** Class and subclass features up to the current level of each class, in level order. */
export function classFeatures(build: CharacterBuild): Entry[] {
    const seen = new Set<string>();
    const entries: Entry[] = [];
    for (const klass of build.classes) {
        const features = srd.features
            .filter(
                (feature) =>
                    feature.class === klass.id &&
                    feature.level <= klass.level &&
                    (feature.subclass === null || feature.subclass === klass.subclass?.srd),
            )
            .sort((a, b) => a.level - b.level);
        for (const feature of features) {
            const name = feature.name.fr ?? feature.name.en ?? feature.id;
            if (seen.has(name)) continue;
            seen.add(name);
            entries.push({ name, rule: `feature.${feature.id}` });
        }
    }
    for (const invocation of build.invocations)
        if (!invocation.disabled) entries.push({ name: invocation.name, detail: "manifestation occulte" });
    return entries;
}

/** Species traits, named as in the French SRD (the titles of the species description). */
export function speciesTraits(build: CharacterBuild): Entry[] {
    const species = speciesById.get(build.species?.srd ?? "");
    if (!species) return [];
    const paragraphs = species.description?.fr ?? [];
    const start = paragraphs.findIndex((paragraph) => paragraph.includes("traits spéciaux suivants"));
    const names = paragraphs
        .slice(start + 1)
        .map((paragraph) => /^([A-ZÉÀÂÎ][^.(:|]{2,40})\. /.exec(paragraph)?.[1])
        .filter((name): name is string => name !== undefined);
    const rule = `species.${species.id}`;
    if (names.length > 0) return names.map((name) => ({ name, rule }));
    const traits = (species.data.traits as { name: string }[] | undefined) ?? [];
    return traits.map((trait) => ({ name: trait.name, rule }));
}

export function feats(build: CharacterBuild): Entry[] {
    return build.feats
        .filter((feat) => !feat.disabled)
        .map((feat) => ({ name: feat.name, rule: featById.has(feat.srd ?? "") ? `feat.${feat.srd}` : undefined }));
}

export type ArmorTraining = "light" | "medium" | "heavy" | "shield";

const WEAPONS: Record<string, string> = {
    "simple-weapons": "Armes courantes",
    "martial-weapons": "Armes de guerre",
};

/** Armor and weapon training of the first class (a multiclass character only gains part of the others'). */
export function training(build: CharacterBuild): { armor: Set<ArmorTraining>; weapons: string[] } {
    const proficiencies = classById.get(build.classes[0]?.id ?? "")?.proficiencies ?? [];
    const armor = new Set<ArmorTraining>();
    if (proficiencies.includes("light-armor")) armor.add("light");
    if (proficiencies.includes("medium-armor")) armor.add("medium");
    if (proficiencies.includes("heavy-armor")) armor.add("heavy");
    if (proficiencies.includes("shields")) armor.add("shield");
    const weapons = proficiencies.flatMap((id) => (WEAPONS[id] ? [WEAPONS[id]] : []));
    return { armor, weapons };
}

/** Size category of the species, e.g. « M » ; « … » when unknown. */
export function size(build: CharacterBuild): string {
    const value = speciesById.get(build.species?.srd ?? "")?.data.size;
    return typeof value === "string" ? (terms.sizes[value] ?? value) : "…";
}

export function alignment(build: CharacterBuild): string {
    if (!build.alignment) return "";
    return terms.alignments[build.alignment] ?? build.alignment;
}
