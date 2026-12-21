import { describe, expect, it } from "vitest";

import {
    adjustDamage,
    applyDamage,
    attackHits,
    averageRoll,
    concentrationDc,
    criticalDice,
    damageAtZero,
    grantTemporary,
    heal,
    rollDeathSave,
    weaponAttack,
} from "../src";

const hp = { current: 20, max: 30, temp: 0 };

describe("dégâts", () => {
    it("résistance, vulnérabilité, immunité", () => {
        expect(adjustDamage({ amount: 11, type: "fire" }, { resistances: ["fire"] })).toBe(5);
        expect(adjustDamage({ amount: 11, type: "fire" }, { vulnerabilities: ["fire"] })).toBe(22);
        expect(adjustDamage({ amount: 11, type: "fire" }, { resistances: ["fire"], vulnerabilities: ["fire"] })).toBe(
            10,
        );
        expect(
            adjustDamage({ amount: 11, type: "poison" }, { immunities: ["poison"], vulnerabilities: ["poison"] }),
        ).toBe(0);
        expect(adjustDamage({ amount: 9, type: "cold" }, { resistances: ["all"] })).toBe(4);
    });

    it("les PV temporaires absorbent d'abord", () => {
        const result = applyDamage({ ...hp, temp: 5 }, [{ amount: 8, type: "slashing" }]);
        expect(result.hp).toEqual({ current: 17, max: 30, temp: 0 });
        expect(result.lost).toBe(3);
        expect(result.concentrationDc).toBe(10);
    });

    it("combine plusieurs types de dégâts", () => {
        const result = applyDamage(
            hp,
            [
                { amount: 6, type: "slashing" },
                { amount: 7, type: "fire" },
            ],
            { resistances: ["fire"] },
        );
        expect(result.total).toBe(9);
        expect(result.hp.current).toBe(11);
    });

    it("tombe à 0 et mort instantanée", () => {
        const down = applyDamage(hp, [{ amount: 25, type: "bludgeoning" }]);
        expect(down).toMatchObject({ droppedToZero: true, instantDeath: false });
        expect(down.hp.current).toBe(0);
        expect(applyDamage(hp, [{ amount: 50, type: "bludgeoning" }]).instantDeath).toBe(true);
    });

    it("DD de concentration : 10 minimum, moitié des dégâts, 30 maximum", () => {
        expect([1, 21, 22, 45, 100].map(concentrationDc)).toEqual([10, 10, 11, 22, 30]);
    });

    it("soins plafonnés et PV temporaires non cumulables", () => {
        expect(heal(hp, 50).current).toBe(30);
        expect(grantTemporary({ ...hp, temp: 8 }, 5).temp).toBe(8);
        expect(grantTemporary({ ...hp, temp: 3 }, 5).temp).toBe(5);
    });
});

describe("jets contre la mort", () => {
    const zero = { successes: 0, failures: 0 };

    it("réussites, échecs, 1 et 20 naturels", () => {
        expect(rollDeathSave(zero, 10)).toEqual({ saves: { successes: 1, failures: 0 }, state: "dying" });
        expect(rollDeathSave(zero, 1).saves.failures).toBe(2);
        expect(rollDeathSave({ successes: 2, failures: 2 }, 20).state).toBe("revived");
        expect(rollDeathSave({ successes: 2, failures: 0 }, 15).state).toBe("stable");
        expect(rollDeathSave({ successes: 0, failures: 2 }, 9).state).toBe("dead");
    });

    it("dégâts à 0 PV", () => {
        expect(damageAtZero(zero, 3, 30).saves.failures).toBe(1);
        expect(damageAtZero(zero, 3, 30, true).saves.failures).toBe(2);
        expect(damageAtZero(zero, 30, 30).state).toBe("dead");
    });
});

describe("attaques", () => {
    const abilities = { str: 16, dex: 18, con: 12, int: 10, wis: 10, cha: 10 };

    it("Force, Dextérité, Finesse, polyvalente", () => {
        const longsword = {
            damage: "1d8",
            versatile: "1d10",
            damageType: "slashing",
            properties: ["versatile"],
            mastery: "sap",
        };
        expect(weaponAttack(longsword, abilities, 2)).toMatchObject({
            ability: "str",
            attackBonus: 5,
            damage: "1d8+3",
            mastery: "sap",
        });
        expect(weaponAttack(longsword, abilities, 2, { twoHanded: true }).damage).toBe("1d10+3");
        const rapier = { damage: "1d8", damageType: "piercing", properties: ["finesse"] };
        expect(weaponAttack(rapier, abilities, 3)).toMatchObject({ ability: "dex", attackBonus: 7, damage: "1d8+4" });
        const longbow = {
            damage: "1d8",
            damageType: "piercing",
            properties: ["ammunition", "heavy", "two-handed"],
            ranged: true,
            bonus: 1,
        };
        expect(weaponAttack(longbow, abilities, 2)).toMatchObject({ attackBonus: 7, damage: "1d8+5" });
    });

    it("arme non maîtrisée et attaque supplémentaire de la propriété Légère", () => {
        const dagger = {
            damage: "1d4",
            damageType: "piercing",
            properties: ["finesse", "light", "thrown"],
            proficient: false,
        };
        expect(weaponAttack(dagger, abilities, 2).attackBonus).toBe(4);
        expect(weaponAttack(dagger, abilities, 2, { offHand: true }).damage).toBe("1d4");
        expect(weaponAttack(dagger, abilities, 2, { offHand: true, twoWeaponFighting: true }).damage).toBe("1d4+4");
        expect(weaponAttack(dagger, { ...abilities, dex: 8, str: 8 }, 2, { offHand: true }).damage).toBe("1d4-1");
    });

    it("touché, critique, échec automatique", () => {
        expect(attackHits(20, 5, 30)).toEqual({ hit: true, critical: true });
        expect(attackHits(1, 40, 10).hit).toBe(false);
        expect(attackHits(12, 15, 15).hit).toBe(true);
    });

    it("dés de critique et moyennes", () => {
        expect(criticalDice("2d6+1d8+3")).toBe("4d6+2d8+3");
        expect(criticalDice("d12+5")).toBe("2d12+5");
        expect(averageRoll("2d6+3")).toBe(10);
        expect(averageRoll("18d10+36")).toBe(135);
        expect(averageRoll("1d4−1")).toBe(1);
    });
});
