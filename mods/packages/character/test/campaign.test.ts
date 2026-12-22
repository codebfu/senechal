import { srd } from "@senechal/srd-data";
import { describe, expect, it } from "vitest";

import {
    diceRange,
    emptyBuild,
    evaluate,
    giveCoins,
    giveItem,
    giveXp,
    leaveShape,
    newCharacter,
    rateGroups,
    splitLinks,
    splitXp,
    tableFromLines,
    tableResult,
    takeShape,
    uncovered,
    wildShapeOptions,
} from "../src";

const monster = (id: string) => srd.monsters.find((entry) => entry.id === id)!;

describe("tables aléatoires", () => {
    it("construit une table d'après des lignes et trouve le résultat", () => {
        const table = tableFromLines("t", "Rencontres", ["Loups", "", "Bandits", "Rien"]);
        expect(table.dice).toBe("1d3");
        expect(tableResult(table, 2)?.text).toBe("Bandits");
        expect(uncovered(table)).toEqual([]);
    });

    it("signale les totaux non couverts", () => {
        expect(diceRange("2d6+1")).toEqual({ min: 3, max: 13 });
        const table = {
            id: "t",
            name: "T",
            dice: "2d6",
            entries: [
                { min: 2, max: 6, text: "a" },
                { min: 8, max: 12, text: "b" },
            ],
        };
        expect(uncovered(table)).toEqual([7]);
        expect(tableResult(table, 7)).toBeUndefined();
    });
});

describe("récompenses", () => {
    it("répartit l'XP et donne pièces et objets", () => {
        expect(splitXp(1000, 3)).toBe(333);
        let hero = newCharacter("c", { ...emptyBuild("Ombre"), classes: [{ id: "rogue", level: 1 }] });
        hero = giveXp(hero, 300);
        hero = giveCoins(hero, { gp: 50, sp: -5 });
        hero = giveItem(
            giveItem(hero, { name: "Potion de soins", srd: "potion-of-healing" }),
            { name: "Potion de soins", srd: "potion-of-healing" },
            2,
        );
        expect(hero.build.xp).toBe(300);
        expect(hero.build.currency.gp).toBe(50);
        expect(hero.build.currency.sp).toBe(0);
        expect(hero.build.inventory).toHaveLength(1);
        expect(hero.build.inventory[0]!.quantity).toBe(3);
    });
});

describe("rencontres", () => {
    it("évalue la difficulté avec les PX des créatures", () => {
        const goblin = monster("goblin-warrior");
        const summary = rateGroups([3, 3, 3, 3], [{ monster: goblin, count: 6 }]);
        expect(summary.xp).toBe(6 * (goblin.xp ?? 0));
        expect(summary.budgets.moderate).toBe(4 * 225);
        expect(summary.difficulty).toBe("low");
        expect(rateGroups([1], [{ monster: monster("adult-red-dragon"), count: 1 }]).difficulty).toBe("beyond");
    });
});

describe("journal", () => {
    it("découpe les liens internes", () => {
        expect(splitLinks("Voir [[Port-Sombre]] et [[Le Baron]].")).toEqual([
            { kind: "text", text: "Voir " },
            { kind: "link", title: "Port-Sombre" },
            { kind: "text", text: " et " },
            { kind: "link", title: "Le Baron" },
            { kind: "text", text: "." },
        ]);
    });
});

describe("Forme sauvage et métamorphose", () => {
    const druid = () =>
        newCharacter("c", {
            ...emptyBuild("Sylve"),
            classes: [{ id: "druid", level: 4 }],
            baseAbilities: { str: 8, dex: 14, con: 14, int: 10, wis: 16, cha: 10 },
        });

    it("propose les bêtes permises par le niveau de druide", () => {
        const options = wildShapeOptions(srd.monsters, 4);
        expect(options.length).toBeGreaterThan(0);
        expect(options.every((beast) => beast.cr <= 0.5 && beast.speed.fly === undefined)).toBe(true);
        expect(wildShapeOptions(srd.monsters, 1)).toEqual([]);
    });

    it("remplace la CA, la Force, la vitesse et les attaques, garde la Sagesse et les PV", () => {
        const wolf = monster("wolf");
        const before = druid();
        const shaped = takeShape(before, wolf, "wild");
        const sheet = evaluate(shaped);
        expect(sheet.sheet.ac).toBe(wolf.ac);
        expect(sheet.abilities.str).toBe(wolf.abilities.str);
        expect(sheet.abilities.wis).toBe(16);
        expect(sheet.sheet.speed).toBe(12);
        expect(sheet.attacks.map((attack) => attack.name)).toContain("Morsure");
        expect(shaped.play.hp.temp).toBe(4);
        expect(shaped.play.hp.current).toBe(before.play.hp.current);
        expect(evaluate(leaveShape(shaped)).sheet.ac).toBe(evaluate(before).sheet.ac);
        const polymorph = takeShape(before, wolf, "polymorph");
        expect(evaluate(polymorph).abilities.wis).toBe(wolf.abilities.wis);
        expect(polymorph.play.hp.temp).toBe(wolf.hp);
    });
});
