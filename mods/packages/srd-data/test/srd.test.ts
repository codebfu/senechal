import { describe, expect, it } from "vitest";

import { byId, label, srd } from "../src";

// Contrôles automatiques du contenu généré (nombre d'entrées, champs manquants, entrées non rapprochées)
describe("contenu du SRD 5.2.1", () => {
    it("contient toutes les entrées attendues", () => {
        expect(srd.spells).toHaveLength(339);
        expect(srd.monsters).toHaveLength(341);
        expect(srd.classes).toHaveLength(12);
        expect(srd.subclasses).toHaveLength(12);
        expect(srd.features).toHaveLength(232);
        expect(srd.feats).toHaveLength(17);
        expect(srd.species).toHaveLength(9);
        expect(srd.backgrounds).toHaveLength(4);
        expect(srd.conditions).toHaveLength(15);
        expect(srd.equipment).toHaveLength(182);
        expect(srd.magicItems.length).toBeGreaterThanOrEqual(262);
    });

    it("a un nom français pour chaque entrée", () => {
        for (const kind of [
            "spells",
            "classes",
            "subclasses",
            "features",
            "feats",
            "species",
            "backgrounds",
            "conditions",
            "equipment",
        ] as const) {
            const missing = (srd[kind] as { id: string; name: { fr: string | null } }[]).filter(
                (entry) => !entry.name.fr,
            );
            expect(
                missing.map((entry) => entry.id),
                kind,
            ).toEqual([]);
        }
        expect(srd.monsters.filter((monster) => !monster.name.fr).map((monster) => monster.id)).toEqual([]);
        expect(srd.magicItems.filter((item) => !item.name.fr).map((item) => item.id)).toEqual([]);
    });

    it("a un texte français pour les sorts, les aptitudes et les états", () => {
        expect(srd.spells.every((spell) => (spell.description.fr?.length ?? 0) > 0)).toBe(true);
        expect(srd.features.every((feature) => (feature.description.fr?.length ?? 0) > 0)).toBe(true);
        expect(srd.conditions.every((condition) => (condition.description.fr?.length ?? 0) > 0)).toBe(true);
    });

    it("rapproche correctement des entrées de référence", () => {
        expect(label(byId("spells", "fireball")?.name)).toBe("Boule de feu");
        expect(byId("spells", "fireball")?.range.fr).toBe("45 m");
        expect(label(byId("monsters", "aboleth")?.name)).toBe("Aboleth");
        expect(label(byId("monsters", "goblin-warrior")?.name)).toBe("Combattant gobelin");
        expect(label(byId("magicItems", "bag-of-holding")?.name)).toBe("Sac sans fond");
        expect(label(byId("equipment", "longsword")?.name)).toBe("Épée longue");
        expect(label(byId("features", "barbarian-rage")?.name)).toBe("Rage");
        expect(label(byId("conditions", "prone")?.name)).toBe("À terre");
        expect(label(byId("classes", "warlock")?.name)).toBe("Occultiste");
    });

    it("a des niveaux de classe complets", () => {
        for (const klass of srd.classes) {
            expect(
                klass.levels.map((level) => level.level),
                klass.id,
            ).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
        }
    });
});
