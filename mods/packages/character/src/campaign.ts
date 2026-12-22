// Campaign tools without interface: random tables, rewards, encounter rating, journal links, Wild Shape.

import { type Difficulty, encounterBudget, grantTemporary, xpForCr } from "@senechal/rules-5e";
import type { Monster } from "@senechal/srd-data";

import type { Character, Coin, InventoryItem } from "./model";

// Random tables

export interface TableEntry {
    min: number;
    max: number;
    text: string;
}

export interface RandomTable {
    id: string;
    name: string;
    /** Dice rolled on the table, e.g. « 1d20 », « 2d6 ». */
    dice: string;
    entries: TableEntry[];
}

/** One line per entry, each covering one value from 1: « 1d<number of entries> ». */
export function tableFromLines(id: string, name: string, lines: readonly string[]): RandomTable {
    const texts = lines.map((line) => line.trim()).filter((line) => line !== "");
    return {
        id,
        name,
        dice: `1d${Math.max(1, texts.length)}`,
        entries: texts.map((text, index) => ({ min: index + 1, max: index + 1, text })),
    };
}

/** Lowest and highest totals of a simple expression such as « 2d6+1 ». */
export function diceRange(dice: string): { min: number; max: number } {
    let min = 0;
    let max = 0;
    for (const match of dice.replace(/\s+/g, "").matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g)) {
        if (match[3] !== undefined) {
            const count = Number(match[2] || "1");
            const sign = match[1] === "-" ? -1 : 1;
            min += sign * count;
            max += sign * count * Number(match[3]);
        } else if (match[5] !== undefined) {
            const value = (match[4] === "-" ? -1 : 1) * Number(match[5]);
            min += value;
            max += value;
        }
    }
    return { min, max };
}

/** Totals of the dice that no entry covers. */
export function uncovered(table: RandomTable): number[] {
    const { min, max } = diceRange(table.dice);
    const missing: number[] = [];
    for (let value = min; value <= max; value++) {
        if (!table.entries.some((entry) => entry.min <= value && value <= entry.max)) missing.push(value);
    }
    return missing;
}

export function tableResult(table: RandomTable, total: number): TableEntry | undefined {
    return table.entries.find((entry) => entry.min <= total && total <= entry.max);
}

// Rewards

/** XP for each character: the total is split, rounded down. */
export function splitXp(total: number, characters: number): number {
    return characters <= 0 ? 0 : Math.floor(total / characters);
}

export function giveXp(character: Character, xp: number): Character {
    return { ...character, build: { ...character.build, xp: Math.max(0, character.build.xp + xp) } };
}

export function giveCoins(character: Character, coins: Partial<Record<Coin, number>>): Character {
    const currency = { ...character.build.currency };
    for (const [coin, amount] of Object.entries(coins) as [Coin, number][]) {
        currency[coin] = Math.max(0, (currency[coin] ?? 0) + amount);
    }
    return { ...character, build: { ...character.build, currency } };
}

/** Adds an item, or raises the quantity of the same unequipped item. */
export function giveItem(character: Character, item: { name: string; srd?: string }, quantity = 1): Character {
    const inventory: InventoryItem[] = character.build.inventory.map((entry) => ({ ...entry }));
    const same = inventory.find(
        (entry) => !entry.equipped && entry.name === item.name && entry.srd === item.srd && !entry.disabled,
    );
    if (same !== undefined) same.quantity += quantity;
    else {
        inventory.push({
            id: `item-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
            name: item.name,
            ...(item.srd === undefined ? {} : { srd: item.srd }),
            quantity,
        });
    }
    return { ...character, build: { ...character.build, inventory } };
}

// Encounters

export interface EncounterGroup {
    monster: Pick<Monster, "id" | "cr" | "xp">;
    count: number;
}

export interface EncounterSummary {
    xp: number;
    budgets: Record<Difficulty, number>;
    difficulty: Difficulty | "beyond" | "trivial";
}

function monsterXp(monster: EncounterGroup["monster"]): number {
    if (monster.xp !== null && monster.xp !== undefined) return monster.xp;
    try {
        return xpForCr(monster.cr);
    } catch {
        return 0;
    }
}

/** XP of the creatures against the party's budgets (2024 rules: no multiplier for the number of creatures). */
export function rateGroups(levels: readonly number[], groups: readonly EncounterGroup[]): EncounterSummary {
    const xp = groups.reduce((sum, group) => sum + monsterXp(group.monster) * Math.max(0, group.count), 0);
    const budgets = {
        low: encounterBudget(levels, "low"),
        moderate: encounterBudget(levels, "moderate"),
        high: encounterBudget(levels, "high"),
    };
    let difficulty: EncounterSummary["difficulty"] = "trivial";
    if (xp > budgets.high) difficulty = "beyond";
    else if (xp > budgets.moderate) difficulty = "high";
    else if (xp > budgets.low) difficulty = "moderate";
    else if (xp >= budgets.low / 2) difficulty = "low";
    return { xp, budgets, difficulty };
}

// Journal

/** Titles linked with `[[Title]]` in a text. */
export function journalLinks(text: string): string[] {
    return [...text.matchAll(/\[\[([^\]]+)\]\]/g)].map((match) => match[1]!.trim());
}

export type JournalPart = { kind: "text"; text: string } | { kind: "link"; title: string };

export function splitLinks(text: string): JournalPart[] {
    const parts: JournalPart[] = [];
    let last = 0;
    for (const match of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
        if (match.index > last) parts.push({ kind: "text", text: text.slice(last, match.index) });
        parts.push({ kind: "link", title: match[1]!.trim() });
        last = match.index + match[0].length;
    }
    if (last < text.length) parts.push({ kind: "text", text: text.slice(last) });
    return parts;
}

// Wild Shape and Polymorph

/** Highest challenge rating and flying allowed for a druid's Wild Shape (2024 rules). */
export function wildShapeLimits(druidLevel: number): { cr: number; fly: boolean } | null {
    if (druidLevel < 2) return null;
    if (druidLevel >= 8) return { cr: 1, fly: true };
    if (druidLevel >= 4) return { cr: 0.5, fly: false };
    return { cr: 0.25, fly: false };
}

export function wildShapeOptions(monsters: readonly Monster[], druidLevel: number): Monster[] {
    const limits = wildShapeLimits(druidLevel);
    if (limits === null) return [];
    return monsters.filter(
        (monster) =>
            monster.type === "beast" && monster.cr <= limits.cr && (limits.fly || monster.speed.fly === undefined),
    );
}

/**
 * Takes a beast's shape. Wild Shape gives temporary HP equal to the druid level, Polymorph equal to the beast's HP;
 * the character keeps their own hit points.
 */
export function takeShape(character: Character, beast: Monster, kind: "wild" | "polymorph"): Character {
    const druid = character.build.classes.find((entry) => entry.id === "druid")?.level ?? 0;
    const temporary = kind === "wild" ? druid : beast.hp;
    const play = character.play;
    return {
        ...character,
        play: {
            ...play,
            hp: grantTemporary(play.hp, temporary),
            shape: {
                kind,
                monster: beast.id,
                name: beast.name.fr ?? beast.name.en ?? beast.id,
                ...(beast.id.startsWith("hb-") ? { statBlock: beast } : {}),
            },
        },
    };
}

export function leaveShape(character: Character): Character {
    return { ...character, play: { ...character.play, shape: null } };
}
