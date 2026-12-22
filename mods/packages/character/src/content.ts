// Homebrew content (spells, items, monsters, feats, species, backgrounds, subclasses, classes) next to the SRD.
// Entries are converted to the SRD shapes, so the sheet, the combat and the creature links use them like SRD content;
// their effects apply to the characters that use them. A campaign keeps its content in a room DataBlock.

import type { Ability, Effect } from "@senechal/rules-5e";
import { type Equipment, type Monster, type MonsterAction, type Spell, srd } from "@senechal/srd-data";

import type { CharacterBuild } from "./model";

export const HOMEBREW_KINDS = [
    "spell",
    "item",
    "monster",
    "feat",
    "species",
    "background",
    "subclass",
    "class",
] as const;
export type HomebrewKind = (typeof HOMEBREW_KINDS)[number];

export const HOMEBREW_LABELS: Record<HomebrewKind, string> = {
    spell: "Sort",
    item: "Objet",
    monster: "Créature",
    feat: "Don",
    species: "Espèce",
    background: "Historique",
    subclass: "Sous-classe",
    class: "Classe",
};

interface HomebrewBase {
    /** Always starts with `hb-`, so it never collides with an SRD id. */
    id: string;
    name: string;
    description: string;
    /** Effects on the characters using it (feat taken, species, background, subclass, item equipped). */
    effects: Effect[];
}

export interface HomebrewSpell extends HomebrewBase {
    kind: "spell";
    level: number;
    school: string;
    classes: string[];
    ritual: boolean;
    concentration: boolean;
    castingTime: string;
    range: string;
    duration: string;
    attack: "melee" | "ranged" | null;
    save: Ability | null;
    damage: { dice: string; type: string } | null;
    /** Extra dice for each slot level above the spell's level. */
    higherDice: string | null;
}

export interface HomebrewItem extends HomebrewBase {
    kind: "item";
    category: "weapon" | "armor" | "shield" | "gear" | "magic";
    weight: number;
    cost: number;
    damage: { dice: string; type: string } | null;
    properties: string[];
    ranged: boolean;
    armor: { type: "light" | "medium" | "heavy"; base: number } | null;
    attunement: boolean;
}

export interface HomebrewMonster extends HomebrewBase {
    kind: "monster";
    statBlock: Monster;
}

export interface HomebrewOther extends HomebrewBase {
    kind: "feat" | "species" | "background" | "subclass" | "class";
    /** Class of a subclass, hit die of a class. */
    parent?: string;
    hitDie?: number;
}

export type Homebrew = HomebrewSpell | HomebrewItem | HomebrewMonster | HomebrewOther;

export interface ContentPack {
    version: 1;
    name: string;
    entries: Homebrew[];
    [key: string]: unknown;
}

export const CONTENT_BLOCK = "contenu";

export function emptyPack(name = "Contenu de la campagne"): ContentPack {
    return { version: 1, name, entries: [] };
}

export function homebrewId(name: string, taken: ReadonlySet<string> = new Set()): string {
    const base = `hb-${
        name
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || "contenu"
    }`;
    let id = base;
    for (let index = 2; taken.has(id); index++) id = `${base}-${index}`;
    return id;
}

const text = (fr: string) => ({ fr, en: null });

export function toSpell(entry: HomebrewSpell): Spell {
    const damage =
        entry.damage === null
            ? null
            : {
                  damage_type: { index: entry.damage.type, name: entry.damage.type },
                  damage_at_slot_level: { [String(entry.level)]: entry.damage.dice },
              };
    return {
        id: entry.id,
        name: text(entry.name),
        level: entry.level,
        school: entry.school,
        classes: entry.classes,
        ritual: entry.ritual,
        concentration: entry.concentration,
        components: [],
        castingTime: text(entry.castingTime),
        range: text(entry.range),
        componentsText: text(""),
        duration: text(entry.duration),
        attackType: entry.attack,
        damage,
        dc: null,
        areaOfEffect: null,
        description: { fr: entry.description.split(/\n{2,}/), en: null },
        higherLevel: {
            fr: null,
            en:
                entry.higherDice === null
                    ? null
                    : `The damage increases by ${entry.higherDice} for each spell slot level above ${entry.level}.`,
        },
        page: 0,
    } as Spell;
}

export function toEquipment(entry: HomebrewItem): Equipment {
    const categories: string[] = [];
    if (entry.category === "weapon") categories.push("weapon", entry.ranged ? "ranged-weapons" : "melee-weapons");
    if (entry.category === "armor" && entry.armor !== null) categories.push("armor", `${entry.armor.type}-armor`);
    if (entry.category === "shield") categories.push("armor", "shields");
    if (entry.category === "gear" || entry.category === "magic") categories.push("adventuring-gear");
    const damage =
        entry.damage === null
            ? null
            : { damage_dice: entry.damage.dice, damage_type: { index: entry.damage.type, name: entry.damage.type } };
    return {
        id: entry.id,
        name: text(entry.name),
        categories,
        cost: { quantity: entry.cost, unit: "gp" },
        weight: entry.weight,
        damage,
        twoHandedDamage: null,
        range: entry.ranged ? { normal: 80, long: 320 } : null,
        throwRange: null,
        properties: entry.properties,
        mastery: null,
        armorClass:
            entry.category === "shield"
                ? { base: 2, dex_bonus: false }
                : entry.armor === null
                  ? null
                  : { base: entry.armor.base, dex_bonus: entry.armor.type !== "heavy" },
        strMinimum: null,
        stealthDisadvantage: null,
        contents: null,
        description: text(entry.description),
    };
}

/** Starts a homebrew monster from an SRD one (the « duplicate then edit » way of the DM). */
export function monsterFrom(base: Monster, name: string, id: string): HomebrewMonster {
    const statBlock = JSON.parse(JSON.stringify(base)) as Monster;
    statBlock.id = id;
    statBlock.name = { fr: name, en: null };
    statBlock.page = null;
    return { id, kind: "monster", name, description: "", effects: [], statBlock };
}

export function blankMonster(name: string, id: string): HomebrewMonster {
    const action: MonsterAction = {
        name: text("Attaque"),
        text: { fr: "Corps à corps : +4. Touché : 5 (1d6 + 2) dégâts contondants.", en: null },
        attackBonus: 4,
        damage: [{ damage_type: { index: "bludgeoning", name: "Bludgeoning" }, damage_dice: "1d6+2" }],
        dc: null,
        usage: null,
    };
    const statBlock: Monster = {
        id,
        name: text(name),
        group: null,
        typeLine: text("Créature de taille M"),
        size: "Medium",
        type: "humanoid",
        alignment: "",
        ac: 12,
        acText: null,
        hp: 11,
        hpRoll: "2d8+2",
        speed: { walk: "30 ft." },
        speedText: null,
        abilities: { str: 10, dex: 12, con: 12, int: 10, wis: 10, cha: 10 },
        saves: null,
        initiative: 1,
        proficiencies: [],
        proficiencyBonus: 2,
        vulnerabilities: [],
        resistances: [],
        immunities: [],
        conditionImmunities: [],
        senses: {},
        languages: text(""),
        fields: {},
        cr: 0.5,
        xp: 100,
        xpInLair: null,
        sections: { actions: [action] },
        page: null,
    } as Monster;
    return { id, kind: "monster", name, description: "", effects: [], statBlock };
}

// Registry: SRD content plus the campaign's homebrew.

const srdSpells = new Map(srd.spells.map((spell) => [spell.id, spell]));
const srdEquipment = new Map(srd.equipment.map((item) => [item.id, item]));
const srdMonsters = new Map(srd.monsters.map((monster) => [monster.id, monster]));

const registry = {
    entries: new Map<string, Homebrew>(),
    spells: new Map<string, Spell>(),
    equipment: new Map<string, Equipment>(),
    monsters: new Map<string, Monster>(),
    version: 0,
};

/** Replaces the homebrew content in use (called when the campaign's content changes). */
export function setHomebrew(entries: readonly Homebrew[]): void {
    registry.entries = new Map(entries.map((entry) => [entry.id, entry]));
    registry.spells = new Map();
    registry.equipment = new Map();
    registry.monsters = new Map();
    for (const entry of entries) {
        if (entry.kind === "spell") registry.spells.set(entry.id, toSpell(entry));
        if (entry.kind === "item") registry.equipment.set(entry.id, toEquipment(entry));
        if (entry.kind === "monster") registry.monsters.set(entry.id, { ...entry.statBlock, id: entry.id });
    }
    registry.version += 1;
}

export function homebrewVersion(): number {
    return registry.version;
}

export function homebrewEntries(): Homebrew[] {
    return [...registry.entries.values()];
}

export function homebrewEntry(id: string | undefined): Homebrew | undefined {
    return id === undefined ? undefined : registry.entries.get(id);
}

export function spellData(id: string | undefined): Spell | undefined {
    if (id === undefined) return undefined;
    return registry.spells.get(id) ?? srdSpells.get(id);
}

export function equipmentData(id: string | undefined): Equipment | undefined {
    if (id === undefined) return undefined;
    return registry.equipment.get(id) ?? srdEquipment.get(id);
}

export function monsterData(id: string | null | undefined): Monster | undefined {
    if (id === null || id === undefined) return undefined;
    return registry.monsters.get(id) ?? srdMonsters.get(id);
}

export function allSpells(): Spell[] {
    return [...srd.spells, ...registry.spells.values()];
}

export function allEquipment(): Equipment[] {
    return [...srd.equipment, ...registry.equipment.values()];
}

export function allMonsters(): Monster[] {
    return [...srd.monsters, ...registry.monsters.values()];
}

/** Effects of the homebrew content a character uses: feats, origin, subclasses, equipped or attuned items. */
export function homebrewEffects(build: CharacterBuild): Effect[] {
    const refs = [
        ...build.feats,
        build.species,
        build.lineage,
        build.background,
        ...build.classes.map((entry) => entry.subclass ?? null),
    ];
    const items = build.inventory.filter((item) => {
        const entry = homebrewEntry(item.srd);
        if (entry?.kind !== "item" || item.disabled) return false;
        return entry.attunement ? item.attuned === true : item.equipped === true;
    });
    return [...refs, ...items].flatMap((ref) => {
        if (ref === null || ref === undefined || ref.disabled) return [];
        const entry = homebrewEntry(ref.srd);
        if (entry === undefined) return [];
        return entry.effects.map((effect) => ({ ...effect, id: `${entry.id}-${effect.id}`, source: entry.name }));
    });
}

/** Merges a pack into the campaign's content: same id replaces, new ids are added. */
export function mergePack(
    current: ContentPack,
    incoming: ContentPack,
): { pack: ContentPack; added: number; replaced: number } {
    const entries = new Map(current.entries.map((entry) => [entry.id, entry]));
    let added = 0;
    let replaced = 0;
    for (const entry of incoming.entries) {
        if (!entry.id.startsWith("hb-") || !HOMEBREW_KINDS.includes(entry.kind)) continue;
        if (entries.has(entry.id)) replaced += 1;
        else added += 1;
        entries.set(entry.id, entry);
    }
    return { pack: { ...current, entries: [...entries.values()] }, added, replaced };
}

/** Reads a pack file, rejecting anything that isn't one. */
export function parsePack(raw: string): ContentPack {
    const data = JSON.parse(raw) as Partial<ContentPack>;
    if (data.version !== 1 || !Array.isArray(data.entries))
        throw new Error("Ce fichier n'est pas un paquet de contenu Sénéchal");
    return { version: 1, name: typeof data.name === "string" ? data.name : "Paquet importé", entries: data.entries };
}
