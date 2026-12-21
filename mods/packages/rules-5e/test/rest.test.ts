import { describe, expect, it } from "vitest";

import {
    budgetPerCharacter,
    encounterBudget,
    freshState,
    longRest,
    rateEncounter,
    shortRest,
    spendSlot,
    useResource,
} from "../src";

describe("repos", () => {
    const tired = {
        ...freshState(40),
        hp: { current: 10, max: 40, temp: 4 },
        hitDiceUsed: { 10: 2 },
        slotsUsed: [2, 1, 0, 0, 0, 0, 0, 0, 0],
        pactUsed: 1,
        resources: [
            { id: "second-wind", name: "Second souffle", max: 2, used: 2, reset: "short" as const },
            { id: "indomitable", name: "Inflexible", max: 1, used: 1, reset: "long" as const },
        ],
        exhaustion: 2,
    };

    it("repos court : dés de vie + Con, pacte et ressources de repos court", () => {
        const rested = shortRest(tired, [{ die: 10, roll: 6 }], 2, { 10: 5 });
        expect(rested.hp.current).toBe(18);
        expect(rested.hitDiceUsed[10]).toBe(3);
        expect(rested.pactUsed).toBe(0);
        expect(rested.resources.map((resource) => resource.used)).toEqual([0, 1]);
        expect(rested.slotsUsed[0]).toBe(2);
        expect(() => shortRest(tired, [{ die: 10, roll: 1 }], 0, { 10: 2 })).toThrow();
    });

    it("repos long 2024 : tout revient, PV temporaires perdus, épuisement −1", () => {
        const rested = longRest(tired);
        expect(rested.hp).toEqual({ current: 40, max: 40, temp: 0 });
        expect(rested.hitDiceUsed).toEqual({});
        expect(rested.slotsUsed.every((used) => used === 0)).toBe(true);
        expect(rested.resources.every((resource) => resource.used === 0)).toBe(true);
        expect(rested.exhaustion).toBe(1);
    });

    it("dépense d'emplacements et de ressources", () => {
        expect(spendSlot(tired, 2, [4, 2]).slotsUsed[1]).toBe(2);
        expect(() => spendSlot(tired, 1, [2])).toThrow();
        expect(() => useResource(tired, "second-wind")).toThrow();
        expect(useResource(longRest(tired), "indomitable").resources[1]!.used).toBe(1);
    });
});

describe("rencontres", () => {
    it("budget de PX (exemples du SRD)", () => {
        expect(encounterBudget([1, 1, 1, 1], "low")).toBe(200);
        expect(encounterBudget([3, 3, 3, 3, 3], "moderate")).toBe(1125);
        expect(budgetPerCharacter(20, "high")).toBe(22000);
    });

    it("évalue une rencontre", () => {
        expect(rateEncounter([1, 1, 1, 1], [1]).difficulty).toBe("low");
        expect(rateEncounter([1, 1, 1, 1], [0.25, 0.25, 0.25, 0.25, 0.25]).difficulty).toBe("moderate");
        expect(rateEncounter([1, 1, 1, 1], [2]).difficulty).toBe("beyond");
    });
});
