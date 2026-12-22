import { srd } from "@senechal/srd-data";
import { afterEach, describe, expect, it } from "vitest";

import {
    type HomebrewItem,
    type HomebrewSpell,
    type HomebrewOther,
    emptyBuild,
    emptyPack,
    evaluate,
    evaluateCreature,
    homebrewId,
    mergePack,
    monsterFrom,
    newCharacter,
    newCreature,
    parsePack,
    setHomebrew,
    spellDamage,
    usableSpells,
    monsterData,
} from "../src";

const flameLance: HomebrewSpell = {
    id: "hb-lance-de-flammes",
    kind: "spell",
    name: "Lance de flammes",
    description: "Une lance de feu.",
    effects: [],
    level: 2,
    school: "evocation",
    classes: ["wizard"],
    ritual: false,
    concentration: false,
    castingTime: "1 action",
    range: "36 m",
    duration: "instantanée",
    attack: "ranged",
    save: null,
    damage: { dice: "3d8", type: "fire" },
    higherDice: "1d8",
};

const ringOfGuard: HomebrewItem = {
    id: "hb-anneau-de-garde",
    kind: "item",
    name: "Anneau de garde",
    description: "",
    effects: [{ id: "ac", name: "Anneau de garde", modifiers: [{ target: "ac", op: "add", value: 2 }] }],
    category: "magic",
    weight: 0,
    cost: 500,
    damage: null,
    properties: [],
    ranged: false,
    armor: null,
    attunement: true,
};

const toughFeat: HomebrewOther = {
    id: "hb-coriace",
    kind: "feat",
    name: "Coriace",
    description: "",
    effects: [{ id: "hp", name: "Coriace", modifiers: [{ target: "hp.perLevel", op: "add", value: 2 }] }],
};

afterEach(() => setHomebrew([]));

describe("contenu maison", () => {
    it("crée des identifiants uniques préfixés", () => {
        expect(homebrewId("Lance de flammes !")).toBe("hb-lance-de-flammes");
        expect(homebrewId("Lance de flammes", new Set(["hb-lance-de-flammes"]))).toBe("hb-lance-de-flammes-2");
    });

    it("rend les sorts maison utilisables en combat, avec les emplacements supérieurs", () => {
        setHomebrew([flameLance]);
        const character = newCharacter("c", {
            ...emptyBuild("Mage"),
            classes: [{ id: "wizard", level: 5 }],
            spells: [{ name: "Lance de flammes", srd: flameLance.id, level: 2, source: "wizard", prepared: true }],
        });
        expect(usableSpells(character).map((spell) => spell.id)).toEqual([flameLance.id]);
        expect(spellDamage(flameLance.id, 4, 5)).toEqual([{ dice: "5d8", type: "fire" }]);
    });

    it("applique les effets des objets harmonisés et des dons maison", () => {
        setHomebrew([ringOfGuard, toughFeat]);
        const build = {
            ...emptyBuild("Guerrier"),
            classes: [{ id: "fighter", level: 2 }],
            inventory: [{ id: "1", name: "Anneau de garde", srd: ringOfGuard.id, quantity: 1, equipped: true }],
        };
        const base = evaluate(newCharacter("c", build)).sheet;
        const attuned = evaluate(
            newCharacter("c", { ...build, inventory: [{ ...build.inventory[0]!, attuned: true }] }),
        ).sheet;
        expect(attuned.ac).toBe(base.ac + 2);
        const tough = evaluate(newCharacter("c", { ...build, feats: [{ name: "Coriace", srd: toughFeat.id }] })).sheet;
        expect(tough.hpMax).toBe(base.hpMax + 4);
    });

    it("duplique un monstre du SRD et garde son profil dans la créature liée", () => {
        const goblin = srd.monsters.find((monster) => monster.id === "goblin-warrior")!;
        const chief = monsterFrom(goblin, "Chef gobelin", "hb-chef-gobelin");
        chief.statBlock.ac = 17;
        chief.statBlock.hp = 30;
        setHomebrew([chief]);
        const creature = newCreature(monsterData(chief.id)!);
        expect(creature.hp.max).toBe(30);
        setHomebrew([]);
        expect(evaluateCreature(creature).ac).toBe(17);
        expect(goblin.ac).toBe(15);
    });

    it("importe un paquet en remplaçant les entrées de même identifiant", () => {
        const current = { ...emptyPack(), entries: [flameLance] };
        const incoming = parsePack(
            JSON.stringify({
                version: 1,
                name: "Paquet",
                entries: [{ ...flameLance, level: 3 }, toughFeat, { id: "x", kind: "feat" }],
            }),
        );
        const { pack, added, replaced } = mergePack(current, incoming);
        expect({ added, replaced }).toEqual({ added: 1, replaced: 1 });
        expect(pack.entries).toHaveLength(2);
        expect(() => parsePack("{}")).toThrow();
    });
});
