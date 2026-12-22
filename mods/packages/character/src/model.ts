// Personnage enregistré : les choix de construction (repris d'AideDD ou de la création guidée)
// et l'état de jeu (PV, ressources, états), séparés pour que la mise à jour d'un import garde l'état.

import type { Abilities, Ability, CharacterState, Condition, Effect, Proficiency, Skill } from "@senechal/rules-5e";
import type { Monster } from "@senechal/srd-data";

/**
 * Référence à un contenu : `srd` est l'identifiant dans le SRD 5.2.1 ; sans `srd`, c'est un contenu maison
 * « à compléter » connu par son nom seul. `disabled` : importé mais désactivé (incohérent avec les règles).
 */
export interface ContentRef {
    name: string;
    srd?: string;
    disabled?: boolean;
}

export interface ClassChoice {
    /** Identifiant SRD de la classe (les 12 classes du SRD). */
    id: string;
    level: number;
    subclass?: ContentRef;
}

export interface SpellChoice extends ContentRef {
    level: number;
    /** Classe ou don qui donne le sort ; `null` si inconnu. */
    source: string | null;
    prepared?: boolean;
    alwaysPrepared?: boolean;
}

export type Coin = "cp" | "sp" | "ep" | "gp" | "pp";

export interface InventoryItem extends ContentRef {
    id: string;
    quantity: number;
    equipped?: boolean;
    attuned?: boolean;
    notes?: string;
}

export interface CharacterBuild {
    name: string;
    classes: ClassChoice[];
    species: ContentRef | null;
    lineage: ContentRef | null;
    background: ContentRef | null;
    /** Valeurs avant les bonus d'historique. */
    baseAbilities: Abilities;
    backgroundBonus: Partial<Abilities>;
    /** Autres hausses (Amélioration de caractéristique, dons). */
    abilityIncreases: Partial<Abilities>;
    skills: Partial<Record<Skill, Proficiency>>;
    savingThrows?: Ability[];
    languages: string[];
    tools: string[];
    alignment: string | null;
    feats: ContentRef[];
    invocations: ContentRef[];
    spells: SpellChoice[];
    /** PV gagnés à chaque niveau après le premier. */
    hpRolls: number[];
    inventory: InventoryItem[];
    currency: Record<Coin, number>;
    xp: number;
    appearance: string;
    backstory: string;
    /** Effets ajoutés à la main (objets magiques, dons maison…). */
    customEffects: Effect[];
    /** Valeurs imposées à la main ; elles priment sur le calcul. */
    overrides: Record<string, number>;
}

export interface ShapeChange {
    kind: "wild" | "polymorph";
    monster: string;
    name: string;
    /** Copy of a homebrew stat block. */
    statBlock?: Monster;
}

export interface PlayState extends CharacterState {
    conditions: Condition[];
    /** Remaining rounds of timed conditions, decremented at the end of the character's turn. */
    conditionRounds?: Partial<Record<Condition, number>>;
    activeEffects: Effect[];
    /** Wild Shape or Polymorph: the beast whose statistics replace the character's. */
    shape?: ShapeChange | null;
    heroicInspiration: boolean;
    notes: string;
}

export interface Character {
    version: 1;
    id: string;
    build: CharacterBuild;
    play: PlayState;
    /** Dernier fichier AideDD importé, conservé tel quel pour l'export sans perte. */
    aidedd?: { xml: string; importedAt: string };
}

export function emptyBuild(name = ""): CharacterBuild {
    return {
        name,
        classes: [],
        species: null,
        lineage: null,
        background: null,
        baseAbilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
        backgroundBonus: {},
        abilityIncreases: {},
        skills: {},
        languages: ["Commun"],
        tools: [],
        alignment: null,
        feats: [],
        invocations: [],
        spells: [],
        hpRolls: [],
        inventory: [],
        currency: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
        xp: 0,
        appearance: "",
        backstory: "",
        customEffects: [],
        overrides: {},
    };
}
