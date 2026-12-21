import { describe, expect, it } from "vitest";

import { compendiumEntries, rarity, ruleEntries } from "../src/entries";

const entries = compendiumEntries();
const byId = new Map(entries.map((entry) => [entry.id, entry]));

describe("entrées du compendium", () => {
    it("ont des identifiants uniques et valides, un nom et un texte", () => {
        expect(byId.size).toBe(entries.length);
        for (const entry of entries) {
            expect(entry.id, entry.id).toMatch(/^[^/\s]+$/);
            expect(entry.name.trim(), entry.id).not.toBe("");
            expect(entry.body.trim(), entry.id).not.toBe("");
            expect(entry.body, entry.id).not.toContain("undefined");
        }
    });

    it("couvrent tout le contenu", () => {
        const count = (prefix: string): number => entries.filter((entry) => entry.id.startsWith(prefix)).length;
        expect(count("spell.")).toBe(339);
        expect(count("monster.")).toBe(341);
        expect(count("class.")).toBe(12);
        expect(count("feature.")).toBe(232);
        expect(count("condition.")).toBe(15);
        expect(count("rule.")).toBeGreaterThan(100);
    });

    it("rangent les sorts par niveau, avec école et classes", () => {
        const fireball = byId.get("spell.fireball")!;
        expect(fireball.name).toBe("Boule de feu");
        expect(fireball.path).toEqual(["Sorts", "Niveau 3"]);
        expect(fireball.group?.["École"]).toBe("Évocation");
        expect(fireball.body).toContain("*Évocation du 3e niveau (Ensorceleur, Magicien)*");
        expect(fireball.body).toContain("**Portée :** 45 m");
        expect(byId.get("spell.fire-bolt")!.path).toEqual(["Sorts", "Sorts mineurs"]);
    });

    it("présentent un profil de créature complet", () => {
        const aboleth = byId.get("monster.aboleth")!;
        expect(aboleth.path).toEqual(["Créatures", "Aberration"]);
        expect(aboleth.group?.FP).toBe("10");
        expect(aboleth.body).toContain("**CA** 17");
        expect(aboleth.body).toContain("| For | Dex | Con | Int | Sag | Cha |");
        expect(aboleth.body).toContain("### Actions légendaires");
        expect(byId.get("monster.goblin-warrior")!.group?.FP).toBe("1/4");
    });

    it("lient les aptitudes depuis la fiche de classe", () => {
        const barbarian = byId.get("class.barbarian")!;
        expect(barbarian.name).toBe("Barbare");
        expect(barbarian.body).toContain("[Rage](compendium:senechal.srd-2024/feature.barbarian-rage)");
        for (const match of entries.flatMap((entry) => [
            ...entry.body.matchAll(/compendium:senechal\.srd-2024\/([^)\s]+)/g),
        ])) {
            expect(byId.has(match[1]!), match[1]).toBe(true);
        }
    });

    it("traduisent les raretés", () => {
        expect(rarity("Very Rare")).toBe("Très rare");
        expect(rarity("Uncommon (+1)")).toBe("Peu courant");
        expect(rarity("Uncommon (+1), Rare (+2), or Very Rare (+3)")).toBe("Variable");
        expect(byId.get("magic-item.bag-of-holding")!.group?.["Rareté"]).toBe("Peu courant");
    });

    it("découpent le glossaire en une entrée par terme", () => {
        const glossary = entries.filter((entry) => entry.id.startsWith("rule.rules-glossary."));
        expect(glossary.map((entry) => entry.name)).toContain("À terre");
        expect(
            ruleEntries("x", [
                { level: 1, title: "Chapitre", paragraphs: ["Intro"], page: 1 },
                { level: 2, title: "Partie", paragraphs: ["| a", "| b"], page: 1 },
            ]),
        ).toEqual([
            expect.objectContaining({ name: "Chapitre", body: "Intro" }),
            expect.objectContaining({ name: "Partie", body: "a  \nb", path: ["Règles", "Chapitre"] }),
        ]);
    });

    it("créditent le SRD", () => {
        expect(byId.get("about")!.body).toContain("Licence Creative Commons Attribution 4.0 International");
    });
});
