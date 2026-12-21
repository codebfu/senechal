import { describe, expect, it } from "vitest";

import { type CharacterInput, type Effect, computeSheet, maxHitPoints, modifier, proficiencyBonus } from "../src";

const abilities = { str: 16, dex: 14, con: 14, int: 10, wis: 12, cha: 8 };

function sheet(input: Partial<CharacterInput> = {}): ReturnType<typeof computeSheet> {
    return computeSheet({ abilities, classes: [{ id: "fighter", level: 1 }], ...input });
}

describe("caractéristiques", () => {
    it("calcule modificateurs et bonus de maîtrise", () => {
        expect([1, 3, 8, 9, 10, 11, 20, 30].map(modifier)).toEqual([-5, -4, -1, -1, 0, 0, 5, 10]);
        expect([1, 4, 5, 8, 9, 12, 13, 16, 17, 20].map(proficiencyBonus)).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 6, 6]);
    });

    it("applique un objet qui fixe une valeur minimale (gantelets de puissance d'ogre)", () => {
        const gauntlets: Effect = {
            id: "g",
            name: "Gantelets",
            modifiers: [{ target: "ability.str", op: "atLeast", value: 19 }],
        };
        expect(sheet({ effects: [gauntlets] }).abilities.str).toEqual({ score: 19, modifier: 4 });
        expect(sheet({ abilities: { ...abilities, str: 20 }, effects: [gauntlets] }).abilities.str.score).toBe(20);
    });

    it("`set` remplace la valeur, `add` s'ajoute ensuite", () => {
        const belt: Effect = {
            id: "c",
            name: "Ceinturon",
            modifiers: [{ target: "ability.str", op: "set", value: 21 }],
        };
        const potion: Effect = { id: "p", name: "Potion", modifiers: [{ target: "ability.str", op: "add", value: 2 }] };
        expect(sheet({ abilities: { ...abilities, str: 23 }, effects: [belt] }).abilities.str.score).toBe(21);
        expect(sheet({ effects: [belt, potion] }).abilities.str.score).toBe(23);
    });
});

describe("sauvegardes et compétences", () => {
    it("ajoute la maîtrise aux sauvegardes de la classe", () => {
        const s = sheet();
        expect(s.saves.str).toMatchObject({ bonus: 5, proficient: true });
        expect(s.saves.con.bonus).toBe(4);
        expect(s.saves.dex).toMatchObject({ bonus: 2, proficient: false });
    });

    it("gère maîtrise, expertise et Touche-à-tout", () => {
        const s = sheet({ classes: [{ id: "bard", level: 5 }], skills: { stealth: 1, persuasion: 2 } });
        expect(s.skills.stealth.bonus).toBe(2 + 3);
        expect(s.skills.persuasion.bonus).toBe(-1 + 6);
        expect(s.skills.arcana.bonus).toBe(0);
        const jack: Effect = {
            id: "j",
            name: "Touche-à-tout",
            modifiers: [{ target: "flag.jackOfAllTrades", op: "flag" }],
        };
        const bard = sheet({ classes: [{ id: "bard", level: 5 }], skills: { stealth: 1 }, effects: [jack] });
        expect(bard.skills.arcana.bonus).toBe(1);
        expect(bard.skills.stealth.bonus).toBe(5);
        expect(bard.initiative.bonus).toBe(3);
    });

    it("calcule les valeurs passives avec avantage et désavantage", () => {
        expect(sheet({ skills: { perception: 1 } }).passive.perception).toBe(13);
        const keen: Effect = {
            id: "k",
            name: "Sens aiguisés",
            modifiers: [{ target: "d20.check.wis.perception", op: "advantage" }],
        };
        expect(sheet({ skills: { perception: 1 }, effects: [keen] }).passive.perception).toBe(18);
        expect(sheet({ conditions: ["poisoned"] }).passive.perception).toBe(6);
    });

    it("ajoute la maîtrise à l'initiative avec Vigilant", () => {
        const alert: Effect = {
            id: "a",
            name: "Vigilant",
            modifiers: [{ target: "d20.check.dex.initiative", op: "add", value: "prof" }],
        };
        expect(sheet({ effects: [alert] }).initiative.bonus).toBe(4);
    });
});

describe("classe d'armure", () => {
    it("sans armure : 10 + Dex", () => {
        expect(sheet().ac).toBe(12);
    });

    it("armures légère, intermédiaire, lourde et bouclier", () => {
        expect(sheet({ armor: { base: 12, type: "light" } }).ac).toBe(14);
        expect(sheet({ abilities: { ...abilities, dex: 18 }, armor: { base: 14, type: "medium" } }).ac).toBe(16);
        expect(sheet({ armor: { base: 18, type: "heavy" }, shield: {} }).ac).toBe(20);
        expect(sheet({ armor: { base: 18, type: "heavy", bonus: 1 }, shield: { bonus: 2 } }).ac).toBe(23);
    });

    it("Défense sans armure du Barbare et du Moine", () => {
        const barbarian: Effect = {
            id: "b",
            name: "Défense sans armure",
            modifiers: [{ target: "ac.formula", op: "flag", text: "10+dex+con" }],
        };
        expect(sheet({ effects: [barbarian] }).ac).toBe(14);
        expect(sheet({ effects: [barbarian], shield: {} }).ac).toBe(16);
        expect(sheet({ effects: [barbarian], armor: { base: 11, type: "light" } }).ac).toBe(13);
        const monk: Effect = {
            id: "m",
            name: "Défense sans armure",
            modifiers: [{ target: "ac.formula", op: "flag", text: "10+dex+wis!shield" }],
        };
        expect(sheet({ abilities: { ...abilities, wis: 16 }, effects: [monk] }).ac).toBe(15);
        expect(sheet({ abilities: { ...abilities, wis: 16 }, effects: [monk], shield: {} }).ac).toBe(14);
    });

    it("Peau d'écorce impose un minimum de 17, et la valeur forcée prime", () => {
        const barkskin: Effect = {
            id: "p",
            name: "Peau d'écorce",
            modifiers: [{ target: "ac", op: "atLeast", value: 17 }],
        };
        expect(sheet({ effects: [barkskin] }).ac).toBe(17);
        expect(sheet({ effects: [barkskin], overrides: { ac: 11 } }).ac).toBe(11);
    });
});

describe("vitesse", () => {
    it("retire 3 m sous une armure lourde trop exigeante et 1,5 m par niveau d'épuisement", () => {
        expect(sheet().speed).toBe(9);
        expect(sheet({ armor: { base: 18, type: "heavy", strMinimum: 15 } }).speed).toBe(9);
        expect(sheet({ armor: { base: 18, type: "heavy", strMinimum: 17 } }).speed).toBe(6);
        expect(sheet({ exhaustion: 2 }).speed).toBe(6);
    });

    it("tombe à 0 si le personnage est agrippé, même avec un bonus", () => {
        const haste: Effect = { id: "h", name: "Hâte", modifiers: [{ target: "speed", op: "add", value: 9 }] };
        expect(sheet({ effects: [haste] }).speed).toBe(18);
        expect(sheet({ effects: [haste], conditions: ["grappled"] }).speed).toBe(0);
    });
});

describe("points de vie", () => {
    it("maximum au niveau 1, moyenne ensuite, Robuste", () => {
        expect(maxHitPoints([{ id: "fighter", level: 1 }], 14)).toBe(12);
        expect(maxHitPoints([{ id: "fighter", level: 3 }], 14)).toBe(12 + 8 + 8);
        expect(maxHitPoints([{ id: "wizard", level: 2 }], 14, [1])).toBe(8 + 3);
        expect(maxHitPoints([{ id: "wizard", level: 2 }], 3)).toBe(2 + 1);
        const tough: Effect = { id: "t", name: "Robuste", modifiers: [{ target: "hp.perLevel", op: "add", value: 2 }] };
        expect(sheet({ classes: [{ id: "fighter", level: 4 }], effects: [tough] }).hpMax).toBe(12 + 3 * 8 + 8);
    });

    it("réserve de dés de vie en multiclassage", () => {
        expect(
            sheet({
                classes: [
                    { id: "fighter", level: 3 },
                    { id: "wizard", level: 2 },
                    { id: "paladin", level: 1 },
                ],
            }).hitDice,
        ).toEqual({ 10: 4, 6: 2 });
    });
});

describe("incantation", () => {
    it("DD et attaque des sorts par classe", () => {
        const s = sheet({ abilities: { ...abilities, int: 18 }, classes: [{ id: "wizard", level: 5 }] });
        expect(s.spellcasting).toEqual([{ classId: "wizard", ability: "int", dc: 15, attack: 7 }]);
        expect(s.spellSlots.slice(0, 3)).toEqual([4, 3, 2]);
    });

    it("emplacements de pacte de l'Occultiste multiclassé", () => {
        const s = sheet({
            classes: [
                { id: "warlock", level: 3 },
                { id: "sorcerer", level: 2 },
            ],
        });
        expect(s.pact).toEqual({ count: 2, level: 2 });
        expect(s.spellSlots.slice(0, 2)).toEqual([3, 0]);
    });
});

describe("états et épuisement", () => {
    it("épuisement : −2 par niveau à tous les jets d20", () => {
        const s = sheet({ exhaustion: 3 });
        expect(s.saves.str.bonus).toBe(5 - 6);
        expect(s.skills.athletics.bonus).toBe(3 - 6);
        expect(s.initiative.bonus).toBe(2 - 6);
    });

    it("paralysé : échec automatique For/Dex, attaques contre avec avantage", () => {
        const s = sheet({ conditions: ["paralyzed"] });
        expect(s.saves.str.autoFail).toBe(true);
        expect(s.saves.wis.autoFail).toBe(false);
        expect(s.attackedBy).toBe("advantage");
        expect(s.speed).toBe(0);
        expect(s.flags).toEqual(expect.arrayContaining(["incapacitated", "critWithin1.5m"]));
    });

    it("avantage et désavantage s'annulent", () => {
        const s = sheet({ conditions: ["restrained", "invisible"] });
        expect(s.attackedBy).toBe("normal");
        expect(s.saves.dex.mode).toBe("disadvantage");
    });

    it("pétrifié : résistance à tous les dégâts, immunité au poison", () => {
        const s = sheet({ conditions: ["petrified"] });
        expect(s.resistances).toEqual(["all"]);
        expect(s.immunities).toEqual(["poison"]);
    });

    it("armure non maîtrisée : désavantage en For et Dex, pas d'incantation", () => {
        const s = sheet({ armor: { base: 18, type: "heavy" }, armorProficient: false });
        expect(s.saves.str.mode).toBe("disadvantage");
        expect(s.skills.stealth.mode).toBe("disadvantage");
        expect(s.saves.wis.mode).toBe("normal");
        expect(s.flags).toContain("cannotCast");
    });

    it("ignore les effets désactivés", () => {
        const bless: Effect = {
            id: "b",
            name: "Bénédiction",
            disabled: true,
            modifiers: [{ target: "d20.save", op: "add", value: 2 }],
        };
        expect(sheet({ effects: [bless] }).saves.str.bonus).toBe(5);
    });
});
