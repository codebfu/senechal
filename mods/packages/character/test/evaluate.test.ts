import { describe, expect, it } from "vitest";

import { type CharacterBuild, emptyBuild, evaluate, newCharacter, syncPlay } from "../src";

function fighter(): CharacterBuild {
    return {
        ...emptyBuild("Brunehilde"),
        classes: [{ id: "fighter", level: 3 }],
        species: { name: "Nain", srd: "dwarf" },
        background: { name: "Soldat", srd: "soldier" },
        baseAbilities: { str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 },
        backgroundBonus: { str: 2, con: 1 },
        skills: { athletics: 1, intimidation: 1, perception: 1 },
        feats: [{ name: "Vigilant", srd: "alert" }],
        inventory: [
            { id: "1", name: "Cotte de mailles", srd: "chain-mail", quantity: 1, equipped: true },
            { id: "2", name: "Bouclier", srd: "shield", quantity: 1, equipped: true },
            { id: "3", name: "Épée longue", srd: "longsword", quantity: 1 },
            { id: "4", name: "Arc long", srd: "longbow", quantity: 1 },
        ],
    };
}

describe("évaluation d'un personnage", () => {
    it("calcule caractéristiques, CA détaillée, PV et attaques", () => {
        const result = evaluate(newCharacter("c1", fighter()));
        expect(result.abilities.str).toBe(17);
        expect(result.breakdowns.abilities.str.terms).toEqual([
            { label: "base", value: 15 },
            { label: "historique", value: 2 },
        ]);
        expect(result.sheet.ac).toBe(18);
        expect(result.breakdowns.ac.terms).toEqual([
            { label: "Cotte de mailles", value: 16 },
            { label: "bouclier", value: 2 },
        ]);
        // 10 + 2×6 + 3 Con×3 + Ténacité naine 3
        expect(result.sheet.hpMax).toBe(10 + 12 + 6 + 3);
        expect(result.sheet.initiative.bonus).toBe(1 + 2);
        expect(result.sheet.speed).toBe(9);
        const sword = result.attacks.find((attack) => attack.itemId === "3")!;
        expect(sword).toMatchObject({ attackBonus: 5, damage: "1d8+3", mastery: "sap" });
        expect(result.attacks.find((attack) => attack.itemId === "4")).toMatchObject({
            ability: "dex",
            attackBonus: 3,
            range: "45 m/180 m",
        });
    });

    it("Défense sans armure et Touche-à-tout selon la classe", () => {
        const build = {
            ...emptyBuild(),
            classes: [
                { id: "barbarian", level: 1 },
                { id: "bard", level: 2 },
            ],
            baseAbilities: { str: 16, dex: 14, con: 16, int: 8, wis: 10, cha: 12 },
        };
        const { sheet } = evaluate(newCharacter("c2", build));
        expect(sheet.ac).toBe(10 + 2 + 3);
        expect(sheet.skills.arcana.bonus).toBe(-1 + 1);
    });

    it("signale l'armure non maîtrisée", () => {
        const build = {
            ...emptyBuild(),
            classes: [{ id: "wizard", level: 1 }],
            inventory: [{ id: "1", name: "Harnois", srd: "plate-armor", quantity: 1, equipped: true }],
        };
        expect(evaluate(newCharacter("c3", build)).sheet.flags).toContain("cannotCast");
        const fighter = { ...build, classes: [{ id: "fighter", level: 1 }] };
        const sheet = evaluate(newCharacter("c5", fighter)).sheet;
        expect(sheet.flags).not.toContain("cannotCast");
        expect(sheet.saves.str.mode).toBe("normal");
    });

    it("garde la perte de PV après une montée de niveau", () => {
        const character = newCharacter("c4", fighter());
        const hurt = {
            ...character,
            play: { ...character.play, hp: { ...character.play.hp, current: character.play.hp.max - 5 } },
        };
        const leveled = syncPlay({ ...hurt, build: { ...hurt.build, classes: [{ id: "fighter", level: 4 }] } });
        expect(leveled.play.hp.max).toBe(character.play.hp.max + 6 + 2 + 1);
        expect(leveled.play.hp.current).toBe(leveled.play.hp.max - 5);
    });
});
