// Types du contenu du SRD 5.2.1. Les textes sont bilingues : `fr` vient du PDF officiel français,
// `en` de 5e-database ; l'un ou l'autre peut manquer (voir data/report.json).

export interface Text {
    fr: string | null;
    en: string | null;
}

export interface Paragraphs {
    fr: string[] | null;
    en: string[] | null;
}

export type AbilityId = "str" | "dex" | "con" | "int" | "wis" | "cha";

export interface Reference {
    index: string;
    name: string;
}

export interface Damage {
    damage_type?: Reference;
    damage_dice?: string;
    damage_at_slot_level?: Record<string, string>;
    damage_at_character_level?: Record<string, string>;
}

export interface Spell {
    id: string;
    name: Text;
    level: number;
    school: string;
    classes: string[];
    ritual: boolean;
    concentration: boolean;
    components: string[];
    castingTime: Text;
    range: Text;
    componentsText: Text;
    duration: Text;
    attackType: "melee" | "ranged" | null;
    damage: Damage | null;
    dc: { dc_type: Reference; dc_success: string } | null;
    areaOfEffect: { type: string; size: number } | null;
    description: Paragraphs;
    higherLevel: Text;
    page: number;
}

export interface MonsterAction {
    name: Text;
    text: Text;
    attackBonus: number | null;
    damage: { damage_type?: Reference; damage_dice?: string }[] | null;
    dc: { dc_type: Reference; dc_value: number; success_type: string } | null;
    usage: { type: string; times?: number; dice?: string; min_value?: number } | null;
}

export interface Monster {
    id: string;
    name: Text;
    group: string | null;
    typeLine: Text;
    size: string;
    type: string;
    alignment: string;
    ac: number;
    hp: number;
    hpRoll: string | null;
    speed: Record<string, string | boolean>;
    abilities: Record<AbilityId, number>;
    saves: Record<AbilityId, number> | null;
    initiative: number | null;
    proficiencies: { id: string; value: number }[];
    proficiencyBonus: number | null;
    vulnerabilities: string[];
    resistances: string[];
    immunities: string[];
    conditionImmunities: string[];
    senses: Record<string, string | number>;
    languages: Text;
    fields: Record<string, string>;
    cr: number;
    xp: number | null;
    xpInLair: number | null;
    sections: {
        traits?: MonsterAction[];
        actions?: MonsterAction[];
        bonusActions?: MonsterAction[];
        reactions?: MonsterAction[];
        legendaryActions?: MonsterAction[];
        legendaryActionsIntro?: Text;
    };
    page: number | null;
}

export interface MagicItem {
    id: string;
    name: Text;
    category: string;
    rarity: string | null;
    attunement: boolean;
    variant: boolean;
    subtitle: Text;
    description: Paragraphs;
    page: number | null;
}

export interface Equipment {
    id: string;
    name: Text;
    categories: string[];
    cost: { quantity: number; unit: "cp" | "sp" | "ep" | "gp" | "pp" };
    weight: number | null;
    damage: { damage_dice: string; damage_type: Reference } | null;
    twoHandedDamage: { damage_dice: string; damage_type: Reference } | null;
    range: { normal: number; long?: number } | null;
    throwRange: { normal: number; long: number } | null;
    properties: string[];
    mastery: string | null;
    armorClass: { base: number; dex_bonus: boolean; max_bonus?: number } | null;
    strMinimum: number | null;
    stealthDisadvantage: boolean | null;
    contents: { item: Reference; quantity: number }[] | null;
    description: Text;
}

export interface ClassLevel {
    level: number;
    profBonus: number;
    features: string[];
    classSpecific: Record<string, unknown> | null;
    spellcasting: Record<string, number> | null;
}

export interface CharacterClass {
    id: string;
    name: Text;
    hitDie: number;
    primaryAbility: { desc: string; all_of?: Reference[]; any_of?: Reference[] } & Record<string, unknown>;
    savingThrows: AbilityId[];
    proficiencies: string[];
    proficiencyChoices: { desc: string; choose: number; type: string; from: unknown }[];
    startingEquipment: { desc: string }[];
    multiclassing: Record<string, unknown>;
    spellcasting: { level: number; spellcasting_ability: Reference } | null;
    levels: ClassLevel[];
    intro: { fr: string[] | null };
}

export interface Subclass {
    id: string;
    class: string;
    name: Text;
    intro: { fr: string[] | null };
}

export interface Feature {
    id: string;
    class: string;
    subclass: string | null;
    level: number;
    name: Text;
    description: Paragraphs;
}

export interface Feat {
    id: string;
    name: Text;
    type: string | null;
    prerequisites: unknown;
    description: Paragraphs;
}

export interface Origin {
    id: string;
    name: Text;
    data: Record<string, unknown>;
    /** Absent pour les traits et lignages : leur texte français fait partie de la description de l'espèce. */
    description?: { fr: string[] | null };
}

export interface Condition {
    id: string;
    name: Text;
    description: Paragraphs;
}

export interface RulesSection {
    level: 1 | 2 | 3 | 4;
    title: string;
    paragraphs: string[];
    page: number;
}

export interface Terms {
    abilities: Record<AbilityId, string>;
    abilityAbbreviations: Record<AbilityId, string>;
    skills: Record<string, string>;
    conditions: Record<string, string>;
    damageTypes: Record<string, string>;
    classes: Record<string, string>;
    subclasses: Record<string, string>;
    species: Record<string, string>;
    backgrounds: Record<string, string>;
    feats: Record<string, string>;
    weaponProperties: Record<string, string>;
    weaponMasteries: Record<string, string>;
    schools: Record<string, string>;
    alignments: Record<string, string>;
    sizes: Record<string, string>;
    creatureTypes: Record<string, string>;
    languages: Record<string, string>;
}
