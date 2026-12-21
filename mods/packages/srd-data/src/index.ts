// Contenu du SRD 5.2.1 (règles 2024), bilingue français / anglais.
// Données générées par scripts/build.py ; voir ATTRIBUTION.md pour la licence (CC-BY-4.0).
import backgrounds from "../data/backgrounds.json" with { type: "json" };
import classes from "../data/classes.json" with { type: "json" };
import conditions from "../data/conditions.json" with { type: "json" };
import equipment from "../data/equipment.json" with { type: "json" };
import feats from "../data/feats.json" with { type: "json" };
import features from "../data/features.json" with { type: "json" };
import magicItems from "../data/magic-items.json" with { type: "json" };
import monsters from "../data/monsters.json" with { type: "json" };
import rules from "../data/rules.json" with { type: "json" };
import species from "../data/species.json" with { type: "json" };
import spells from "../data/spells.json" with { type: "json" };
import subclasses from "../data/subclasses.json" with { type: "json" };
import subspecies from "../data/subspecies.json" with { type: "json" };
import terms from "../data/terms.json" with { type: "json" };
import traits from "../data/traits.json" with { type: "json" };

import type {
    CharacterClass,
    Condition,
    Equipment,
    Feat,
    Feature,
    MagicItem,
    Monster,
    Origin,
    RulesSection,
    Spell,
    Subclass,
    Terms,
    Text,
} from "./types";

export type * from "./types";

export interface Srd {
    spells: Spell[];
    monsters: Monster[];
    magicItems: MagicItem[];
    equipment: Equipment[];
    classes: CharacterClass[];
    subclasses: Subclass[];
    features: Feature[];
    feats: Feat[];
    species: Origin[];
    subspecies: Origin[];
    backgrounds: Origin[];
    traits: Origin[];
    conditions: Condition[];
    rules: Record<string, RulesSection[]>;
    terms: Terms;
}

export const srd: Srd = {
    spells: spells as unknown as Spell[],
    monsters: monsters as unknown as Monster[],
    magicItems: magicItems as unknown as MagicItem[],
    equipment: equipment as unknown as Equipment[],
    classes: classes as unknown as CharacterClass[],
    subclasses: subclasses as unknown as Subclass[],
    features: features as unknown as Feature[],
    feats: feats as unknown as Feat[],
    species: species as unknown as Origin[],
    subspecies: subspecies as unknown as Origin[],
    backgrounds: backgrounds as unknown as Origin[],
    traits: traits as unknown as Origin[],
    conditions: conditions as unknown as Condition[],
    rules: rules as unknown as Record<string, RulesSection[]>,
    terms: terms as unknown as Terms,
};

// Nom à afficher : français, sinon anglais
export function label(text: Text | null | undefined): string {
    return text?.fr ?? text?.en ?? "";
}

// Index par identifiant, construit à la demande
const indexes = new Map<string, Map<string, unknown>>();

export function byId<K extends keyof Srd>(kind: K, id: string): (Srd[K] extends (infer T)[] ? T : never) | undefined {
    let index = indexes.get(kind);
    if (index === undefined) {
        const list = srd[kind] as unknown as { id: string }[];
        index = new Map(list.map((entry) => [entry.id, entry]));
        indexes.set(kind, index);
    }
    return index.get(id) as (Srd[K] extends (infer T)[] ? T : never) | undefined;
}

// Mention exigée par la licence CC-BY-4.0 du SRD 5.2.1 (version française, page « Informations légales »)
export const ATTRIBUTION_FR =
    "Cette œuvre inclut du matériel issu du System Reference Document 5.2.1 (« SRD 5.2.1 ») de Wizards of the Coast LLC, disponible à l'adresse https://www.dndbeyond.com/srd. Le SRD 5.2.1 est régi par la Licence Creative Commons Attribution 4.0 International, disponible à l'adresse https://creativecommons.org/licenses/by/4.0/legalcode.";
