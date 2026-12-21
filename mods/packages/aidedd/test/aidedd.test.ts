import { evaluate, newCharacter } from "@senechal/character";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { decode, encode, exportAidedd, importAidedd, parseCreator, updateCreator } from "../src";

const fixture = (name: string): string => readFileSync(join(import.meta.dirname, "fixtures", name), "utf-8");
const item = (report: ReturnType<typeof importAidedd>["report"], value: string) =>
    report.find((entry) => entry.value === value);

describe("lecture du XML", () => {
    it("décode et encode les entités comme AideDD", () => {
        expect(decode("l&#039;Ardente &amp; co")).toBe("l'Ardente & co");
        expect(encode("sac d'érudit <2>")).toBe("sac d&#039;érudit &lt;2&gt;");
    });

    it("ne réécrit que les balises modifiées", () => {
        const xml =
            '<?xml version="1.0"?>\n<creator>\n<version>0.8</version>\n<name>A</name>\n<x>garde</x>\n</creator>';
        const updated = updateCreator(
            xml,
            new Map([
                ["name", "B'"],
                ["neuf", "1"],
            ]),
        );
        expect(updated).toBe(
            '<?xml version="1.0"?>\n<creator>\n<version>0.8</version>\n<name>B&#039;</name>\n<x>garde</x>\n<neuf>1</neuf>\n</creator>',
        );
        expect(parseCreator(updated).fields.get("name")).toBe("B'");
    });

    it("refuse un fichier qui n'est pas un personnage", () => {
        expect(() => importAidedd("<html></html>")).toThrow("<creator>");
    });
});

describe("import : guerrier / magicien multiclassé", () => {
    const { build, report, warnings } = importAidedd(fixture("brunehilde.xml"));

    it("reprend classes, sous-classe, origines et caractéristiques", () => {
        expect(warnings).toEqual([]);
        expect(build.name).toBe("Brunehilde l'Ardente");
        expect(build.classes).toEqual([
            { id: "fighter", level: 5, subclass: { name: "Champion", srd: "champion" } },
            { id: "wizard", level: 3 },
        ]);
        expect(build.species).toEqual({ name: "Humain", srd: "human" });
        expect(build.background).toEqual({ name: "Soldat", srd: "soldier" });
        expect(build.baseAbilities).toEqual({ str: 15, dex: 13, con: 14, int: 12, wis: 10, cha: 8 });
        expect(build.backgroundBonus).toEqual({ str: 2, con: 1 });
        expect(build.skills).toEqual({ athletics: 1, intimidation: 1, perception: 1 });
        expect(build.hpRolls).toEqual([7, 6, 8, 10, 4, 5, 6]);
        expect(build.xp).toBe(14000);
    });

    it("relie le SRD, crée le hors SRD « à compléter » et désactive l'incohérent", () => {
        expect(item(report, "Vigilant")).toMatchObject({ status: "srd", srd: "alert" });
        expect(item(report, "Robuste")).toMatchObject({ status: "custom" });
        expect(item(report, "Main de mage")).toMatchObject({
            status: "srd",
            srd: "mage-hand",
            note: "nom officiel : Main du mage",
        });
        expect(item(report, "Boule de feu")).toMatchObject({ status: "disabled" });
        expect(item(report, "Foulée brumeuse")).toMatchObject({ status: "srd" });
        expect(build.spells.find((spell) => spell.srd === "fireball")).toMatchObject({
            level: 3,
            source: "wizard",
            disabled: true,
        });
        expect(report.find((entry) => entry.field === "manoeuv")).toMatchObject({ status: "kept" });
        expect(item(report, "Coup de bouclier")).toMatchObject({ status: "kept" });
    });

    it("convertit l'équipement sans doublon", () => {
        expect(
            build.inventory.map((entry) => [entry.srd ?? entry.name, entry.quantity, entry.equipped ?? false]),
        ).toEqual([
            ["chain-mail", 1, true],
            ["shield", 1, true],
            ["longsword", 1, false],
            ["light-crossbow", 1, false],
            ["bolts", 20, false],
            ["explorers-pack", 1, false],
            ["spellbook", 1, false],
            ["insigne de grade", 1, false],
        ]);
        expect(build.currency.gp).toBe(42);
    });

    it("donne une fiche cohérente", () => {
        const { sheet } = evaluate(newCharacter("b", build));
        expect(sheet.level).toBe(8);
        expect(sheet.ac).toBe(16 + 2 + 1);
        expect(sheet.spellSlots.slice(0, 3)).toEqual([4, 2, 0]);
        expect(sheet.hpMax).toBe(10 + 7 + 6 + 8 + 10 + 4 + 5 + 6 + 8 * 2);
    });
});

describe("import : roublard avec expertise", () => {
    const { build, report } = importAidedd(fixture("ombre.xml"));

    it("expertise, compétences de classe et objet harmonisé", () => {
        expect(build.skills).toEqual({ "sleight-of-hand": 2, stealth: 2, acrobatics: 1, investigation: 1 });
        expect(build.classes[0]).toEqual({ id: "rogue", level: 4, subclass: { name: "Voleur", srd: "thief" } });
        expect(build.inventory.find((entry) => entry.srd === "cloak-of-elvenkind")).toMatchObject({ attuned: true });
        expect(build.inventory.find((entry) => entry.srd === "dagger")?.quantity).toBe(2);
        expect(item(report, "Amélioration de caractéristique")).toMatchObject({ status: "srd" });
    });
});

describe("export", () => {
    it("un aller-retour sans modification rend le fichier à l'identique", () => {
        for (const name of ["brunehilde.xml", "ombre.xml"]) {
            const xml = fixture(name);
            const character = { ...newCharacter("x", importAidedd(xml).build), aidedd: { xml, importedAt: "" } };
            expect(exportAidedd(character)).toBe(xml);
        }
    });

    it("après une montée de niveau, seuls les champs concernés changent et le réimport est fidèle", () => {
        const xml = fixture("ombre.xml");
        const character = { ...newCharacter("x", importAidedd(xml).build), aidedd: { xml, importedAt: "" } };
        const leveled = {
            ...character,
            build: {
                ...character.build,
                classes: [{ ...character.build.classes[0]!, level: 5 }],
                hpRolls: [...character.build.hpRolls, 7],
                currency: { ...character.build.currency, gp: 118 },
            },
        };
        const exported = exportAidedd(leveled);
        const changed = [...parseCreator(exported).fields]
            .filter(([tag, value]) => parseCreator(xml).fields.get(tag) !== value)
            .map(([tag]) => tag);
        expect(changed.sort()).toEqual(["gp", "hp", "level1"]);
        const again = importAidedd(exported).build;
        expect(again.classes[0]!.level).toBe(5);
        expect(again.hpRolls).toEqual([5, 5, 6, 7]);
        expect(again.currency.gp).toBe(118);
        expect(again.inventory).toEqual(character.build.inventory);
    });
});

// Vrais fichiers de joueurs : jamais versionnés (tests-prives/ est ignoré par git), test sauté s'ils sont absents.
const prive = join(import.meta.dirname, "..", "..", "..", "..", "tests-prives", "Vael'khor (Khel).xml");
describe.skipIf(!existsSync(prive))("fichier d'exemple réel (local)", () => {
    it("s'importe avec le rapport attendu et fait l'aller-retour sans perte", () => {
        const xml = readFileSync(prive, "utf-8");
        const { build, report } = importAidedd(xml);
        expect(build.classes).toEqual([{ id: "warlock", level: 1 }]);
        expect(build.background?.srd).toBe("acolyte");
        expect(build.species?.srd).toBe("goliath");
        expect(build.lineage?.srd).toBe("giant-ancestry-clouds-jaunt");
        expect(build.backgroundBonus).toEqual({ wis: 1, cha: 2 });
        expect(build.skills).toEqual({ arcana: 1, deception: 1, insight: 1, religion: 1 });
        for (const name of [
            "Compréhension des langues",
            "Flamme sacrée",
            "Lumière",
            "Soins",
            "Initié à la magie",
            "Pacte de la lame",
        ]) {
            expect(item(report, name)?.status, name).toBe("srd");
        }
        expect(item(report, "Main de mage")).toMatchObject({ status: "srd", srd: "mage-hand" });
        expect(item(report, "Glas")?.status).toBe("custom");
        expect(item(report, "Tentacules de Hadar")?.status).toBe("custom");
        expect(build.inventory.map((entry) => entry.srd)).toEqual(
            expect.arrayContaining(["leather-armor", "sickle", "dagger", "calligraphers-supplies"]),
        );
        expect(build.inventory.find((entry) => entry.srd === "dagger")?.quantity).toBe(2);
        expect(build.currency.gp).toBe(23);
        const character = { ...newCharacter("k", build), aidedd: { xml, importedAt: "" } };
        expect(exportAidedd(character)).toBe(xml);
        console.info(
            report
                .map(
                    (entry) =>
                        `${entry.section} | ${entry.value} | ${entry.status}${entry.note ? ` (${entry.note})` : ""}`,
                )
                .join("\n"),
        );
    });
});
