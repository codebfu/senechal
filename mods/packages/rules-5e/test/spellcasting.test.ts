import { describe, expect, it } from "vitest";

import { casterLevel, pactSlots, spellSlots } from "../src";

describe("emplacements de sorts", () => {
    it("lanceurs complets, moitié et tiers en classe unique", () => {
        expect(spellSlots([{ id: "wizard", level: 20 }])).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1]);
        expect(spellSlots([{ id: "paladin", level: 1 }]).slice(0, 2)).toEqual([2, 0]);
        expect(spellSlots([{ id: "ranger", level: 5 }]).slice(0, 3)).toEqual([4, 2, 0]);
        expect(spellSlots([{ id: "fighter", level: 2, subclass: "eldritch-knight" }])[0]).toBe(0);
        expect(spellSlots([{ id: "fighter", level: 3, subclass: "eldritch-knight" }])[0]).toBe(2);
        expect(spellSlots([{ id: "fighter", level: 7, subclass: "eldritch-knight" }]).slice(0, 2)).toEqual([4, 2]);
        expect(spellSlots([{ id: "barbarian", level: 20 }]).every((count) => count === 0)).toBe(true);
    });

    it("multiclassage 2024 : moitié arrondie au supérieur, tiers arrondi à l'inférieur", () => {
        expect(
            casterLevel([
                { id: "paladin", level: 3 },
                { id: "sorcerer", level: 2 },
            ]),
        ).toBe(4);
        expect(
            casterLevel([
                { id: "ranger", level: 1 },
                { id: "paladin", level: 1 },
            ]),
        ).toBe(2);
        expect(
            casterLevel([
                { id: "fighter", level: 5, subclass: "eldritch-knight" },
                { id: "wizard", level: 1 },
            ]),
        ).toBe(2);
        expect(
            casterLevel([
                { id: "warlock", level: 5 },
                { id: "cleric", level: 1 },
            ]),
        ).toBe(1);
    });

    it("magie de pacte", () => {
        expect([1, 2, 3, 5, 9, 11, 17, 20].map((level) => pactSlots(level))).toEqual([
            { count: 1, level: 1 },
            { count: 2, level: 1 },
            { count: 2, level: 2 },
            { count: 2, level: 3 },
            { count: 2, level: 5 },
            { count: 3, level: 5 },
            { count: 4, level: 5 },
            { count: 4, level: 5 },
        ]);
    });
});
