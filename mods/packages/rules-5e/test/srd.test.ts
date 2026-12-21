// Contrôle croisé du moteur avec les tables du SRD (5e-database + PDF français).
import { srd } from "@senechal/srd-data";
import { describe, expect, it } from "vitest";

import { CLASSES, pactSlots, proficiencyBonus, spellSlots, xpForCr } from "../src";

describe("cohérence avec les données du SRD", () => {
    it("reprend dés de vie et sauvegardes des 12 classes", () => {
        for (const klass of srd.classes) {
            expect(CLASSES[klass.id]?.hitDie, klass.id).toBe(klass.hitDie);
            expect([...(CLASSES[klass.id]?.saves ?? [])].sort(), klass.id).toEqual([...klass.savingThrows].sort());
        }
    });

    it("donne le bonus de maîtrise de chaque niveau", () => {
        for (const level of srd.classes[0]!.levels) expect(proficiencyBonus(level.level)).toBe(level.profBonus);
    });

    it("donne les emplacements de sorts de chaque classe à chaque niveau", () => {
        for (const klass of srd.classes) {
            for (const level of klass.levels) {
                const casting = level.spellcasting;
                if (casting === null || casting.spell_slots_level_1 === undefined) continue;
                const expected = Array.from({ length: 9 }, (_, i) => casting[`spell_slots_level_${i + 1}`] ?? 0);
                if (klass.id === "warlock") {
                    const pact = pactSlots(level.level);
                    const fromData = expected
                        .map((count, i) => ({ count, level: i + 1 }))
                        .filter((slot) => slot.count > 0);
                    expect(fromData, `warlock ${level.level}`).toEqual([pact]);
                } else
                    expect(spellSlots([{ id: klass.id, level: level.level }]), `${klass.id} ${level.level}`).toEqual(
                        expected,
                    );
            }
        }
    });

    it("donne les PX de chaque FP des monstres", () => {
        // FP 0 : 10 PX, ou 0 PX pour une créature sans attaque efficace (Criard).
        // L'Archimage affiche 8 000 PX dans le SRD alors que la table donne 8 400 pour le FP 12 : coquille de la source.
        for (const monster of srd.monsters) {
            if (monster.xp === null || monster.id === "archmage") continue;
            if (monster.cr === 0) expect([0, 10], monster.id).toContain(monster.xp);
            else expect(xpForCr(monster.cr), monster.id).toBe(monster.xp);
        }
    });
});
