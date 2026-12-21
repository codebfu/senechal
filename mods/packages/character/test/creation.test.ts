import { describe, expect, it } from "vitest";

import {
    applyBackground,
    emptyBuild,
    fourD6DropLowest,
    hpGain,
    isStandardArray,
    levelUp,
    multiclassProblems,
    nextLevelInfo,
    pointBuyCost,
    validBackgroundBonus,
} from "../src";

describe("création", () => {
    it("achat de points, tableau standard, 4d6", () => {
        expect(pointBuyCost({ str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 })).toBe(27);
        expect(pointBuyCost({ str: 16, dex: 8, con: 8, int: 8, wis: 8, cha: 8 })).toBeNull();
        expect(isStandardArray({ str: 8, dex: 15, con: 13, int: 14, wis: 10, cha: 12 })).toBe(true);
        expect(fourD6DropLowest([1, 6, 4, 5])).toBe(15);
    });

    it("historique : bonus +2/+1 ou +1/+1/+1, don d'origine et compétences", () => {
        expect(validBackgroundBonus("acolyte", { wis: 2, cha: 1 })).toBe(true);
        expect(validBackgroundBonus("acolyte", { int: 1, wis: 1, cha: 1 })).toBe(true);
        expect(validBackgroundBonus("acolyte", { str: 2, cha: 1 })).toBe(false);
        expect(validBackgroundBonus("acolyte", { wis: 2, cha: 2 })).toBe(false);
        const build = applyBackground(emptyBuild(), "acolyte", { wis: 2, cha: 1 });
        expect(build.background).toEqual({ name: "Acolyte", srd: "acolyte" });
        expect(build.feats).toEqual([{ name: "Initié à la magie", srd: "magic-initiate" }]);
        expect(build.skills).toEqual({ insight: 1, religion: 1 });
        expect(() => applyBackground(emptyBuild(), "acolyte", { str: 2, dex: 1 })).toThrow();
    });
});

describe("montée de niveau", () => {
    const wizard = {
        ...emptyBuild(),
        classes: [{ id: "wizard", level: 1 }],
        baseAbilities: { str: 8, dex: 14, con: 14, int: 15, wis: 12, cha: 10 },
    };

    it("PV : moyenne ou jet valide", () => {
        expect(hpGain("wizard", { kind: "average" })).toBe(4);
        expect(hpGain("barbarian", { kind: "roll", value: 12 })).toBe(12);
        expect(() => hpGain("wizard", { kind: "roll", value: 7 })).toThrow();
    });

    it("ajoute un niveau et ses PV", () => {
        const next = levelUp(wizard, "wizard", { kind: "roll", value: 5 });
        expect(next.classes).toEqual([{ id: "wizard", level: 2 }]);
        expect(next.hpRolls).toEqual([5]);
    });

    it("vérifie les prérequis de multiclassage", () => {
        expect(multiclassProblems(wizard, "fighter")).toEqual([]);
        expect(
            multiclassProblems({ ...wizard, baseAbilities: { ...wizard.baseAbilities, dex: 12 } }, "fighter"),
        ).toEqual(["Guerrier : Force 13 ou Dextérité 13 requise"]);
        expect(multiclassProblems(wizard, "paladin")).toEqual([
            "Paladin : Force 13 requise",
            "Paladin : Charisme 13 requise",
        ]);
        expect(multiclassProblems(wizard, "rogue")).toEqual([]);
        expect(() => levelUp(wizard, "paladin", { kind: "average" })).toThrow("Paladin");
    });

    it("annonce sous-classe, amélioration et aptitudes du niveau", () => {
        const two = { ...wizard, classes: [{ id: "wizard", level: 2 }] };
        expect(nextLevelInfo(two, "wizard")).toMatchObject({ level: 3, classLevel: 3, subclassChoice: true });
        const three = { ...wizard, classes: [{ id: "wizard", level: 3 }] };
        expect(nextLevelInfo(three, "wizard").abilityScoreImprovement).toBe(true);
    });
});
