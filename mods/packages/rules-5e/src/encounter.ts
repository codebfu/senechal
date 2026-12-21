// Rencontres de combat (« Boîte à outils du MJ », SRD 5.2.1) : budget de PX par personnage et PX par FP.

export type Difficulty = "low" | "moderate" | "high";

/** Budget de PX par personnage, niveaux 1 à 20 : faible, modérée, élevée. */
const BUDGET: [number, number, number][] = [
    [50, 75, 100],
    [100, 150, 200],
    [150, 225, 400],
    [250, 375, 500],
    [500, 750, 1100],
    [600, 1000, 1400],
    [750, 1300, 1700],
    [1000, 1700, 2100],
    [1300, 2000, 2600],
    [1600, 2300, 3100],
    [1900, 2900, 4100],
    [2200, 3700, 4700],
    [2600, 4200, 5400],
    [2900, 4900, 6200],
    [3300, 5400, 7800],
    [3800, 6100, 9800],
    [4500, 7200, 11700],
    [5000, 8700, 14200],
    [5500, 10700, 17200],
    [6400, 13200, 22000],
];

const DIFFICULTIES: Difficulty[] = ["low", "moderate", "high"];

export function budgetPerCharacter(level: number, difficulty: Difficulty): number {
    return BUDGET[Math.min(20, Math.max(1, level)) - 1]![DIFFICULTIES.indexOf(difficulty)]!;
}

/** Budget du groupe : somme des budgets de chaque personnage (les niveaux peuvent différer). */
export function encounterBudget(levels: readonly number[], difficulty: Difficulty): number {
    return levels.reduce((sum, level) => sum + budgetPerCharacter(level, difficulty), 0);
}

const XP_BY_CR: Record<string, number> = {
    "0": 10,
    "0.125": 25,
    "0.25": 50,
    "0.5": 100,
    "1": 200,
    "2": 450,
    "3": 700,
    "4": 1100,
    "5": 1800,
    "6": 2300,
    "7": 2900,
    "8": 3900,
    "9": 5000,
    "10": 5900,
    "11": 7200,
    "12": 8400,
    "13": 10000,
    "14": 11500,
    "15": 13000,
    "16": 15000,
    "17": 18000,
    "18": 20000,
    "19": 22000,
    "20": 25000,
    "21": 33000,
    "22": 41000,
    "23": 50000,
    "24": 62000,
    "25": 75000,
    "26": 90000,
    "27": 105000,
    "28": 120000,
    "29": 135000,
    "30": 155000,
};

export function xpForCr(cr: number): number {
    const xp = XP_BY_CR[String(cr)];
    if (xp === undefined) throw new Error(`FP inconnu : ${cr}`);
    return xp;
}

export interface EncounterRating {
    xp: number;
    budgets: Record<Difficulty, number>;
    /** Plus petite difficulté dont le budget couvre les PX de la rencontre ; « beyond » au-delà d'élevée. */
    difficulty: Difficulty | "beyond";
}

export function rateEncounter(levels: readonly number[], crs: readonly number[]): EncounterRating {
    const xp = crs.reduce((sum, cr) => sum + xpForCr(cr), 0);
    const budgets = {
        low: encounterBudget(levels, "low"),
        moderate: encounterBudget(levels, "moderate"),
        high: encounterBudget(levels, "high"),
    };
    let difficulty: EncounterRating["difficulty"] = "low";
    if (xp > budgets.high) difficulty = "beyond";
    else if (xp > budgets.moderate) difficulty = "high";
    else if (xp > budgets.low) difficulty = "moderate";
    return { xp, budgets, difficulty };
}
