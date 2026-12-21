// Export vers AideDD : on repart du dernier XML importé et on ne réécrit que les champs dont la partie
// correspondante de la construction a changé depuis l'import. Un aller-retour sans modification rend donc
// exactement le fichier d'origine, et les éléments importés désactivés gardent leur valeur d'origine.

import type { Character, CharacterBuild, InventoryItem } from "@senechal/character";
import { ABILITIES } from "@senechal/rules-5e";
import { srd } from "@senechal/srd-data";

import { importAidedd } from "./convert";
import { classToId } from "./ids";
import { updateCreator } from "./xml";

/** Fichier minimal quand le personnage n'a jamais été importé d'AideDD. */
export const EMPTY_CREATOR = `<?xml version="1.0" encoding="UTF-8"?>
<creator>
<version>0.8</version>
<confLang>fr</confLang>
</creator>`;

function same(a: unknown, b: unknown): boolean {
    return JSON.stringify(a) === JSON.stringify(b);
}

function signed(value: number | undefined): string {
    return value ? (value > 0 ? `+${value}` : String(value)) : "";
}

function padded(values: readonly string[], length: number): string {
    return Array.from({ length }, (_, index) => values[index] ?? "").join(",");
}

function inventoryShape(items: readonly InventoryItem[]): unknown {
    return items.map((item) => [item.srd ?? item.name, item.quantity, Boolean(item.equipped)]);
}

export function exportAidedd(character: Character): string {
    const original = character.aidedd?.xml ?? EMPTY_CREATOR;
    const before: CharacterBuild = importAidedd(original).build;
    const build = character.build;
    const updates = new Map<string, string>();

    if (build.name !== before.name) updates.set("name", build.name);
    if (build.xp !== before.xp) updates.set("XP", String(build.xp));

    if (
        !same(
            build.classes.map((c) => [c.id, c.level]),
            before.classes.map((c) => [c.id, c.level]),
        )
    ) {
        const [first, second] = build.classes;
        updates.set("class1", first ? classToId(first.id) : "1");
        updates.set("level1", String(first?.level ?? 0));
        updates.set("class2", second ? classToId(second.id) : "1");
        updates.set("level2", String(second?.level ?? 0));
    }
    const subclass = build.classes.find((entry) => entry.subclass)?.subclass;
    const subclassBefore = before.classes.find((entry) => entry.subclass)?.subclass;
    if ((subclass?.name ?? "") !== (subclassBefore?.name ?? "")) updates.set("subClassName", subclass?.name ?? "");

    for (const ability of ABILITIES) {
        if (build.baseAbilities[ability] !== before.baseAbilities[ability])
            updates.set(ability, String(build.baseAbilities[ability]));
        if ((build.backgroundBonus[ability] ?? 0) !== (before.backgroundBonus[ability] ?? 0))
            updates.set(`b${ability}`, signed(build.backgroundBonus[ability]));
    }

    if (
        !same(
            build.feats.map((feat) => feat.name),
            before.feats.map((feat) => feat.name),
        )
    ) {
        // Les cases de dons sont positionnelles (0 espèce, 1 historique, 2 manifestation, 3 style, 4+ niveaux)
        updates.set("feats", padded(["", ...build.feats.map((feat) => feat.name)], 21));
    }
    if (
        !same(
            build.invocations.map((item) => item.name),
            before.invocations.map((item) => item.name),
        )
    ) {
        updates.set("invoc", padded(["", ...build.invocations.map((item) => item.name)], 10));
    }

    const rowSpells = (b: CharacterBuild) => b.spells.filter((spell) => spell.source !== "feat");
    if (
        !same(
            rowSpells(build).map((s) => [s.name, s.level, s.source]),
            rowSpells(before).map((s) => [s.name, s.level, s.source]),
        )
    ) {
        for (let row = 0; row < 20; row++) {
            const classId = build.classes[row < 10 ? 0 : 1]?.id;
            const names = rowSpells(build)
                .filter((spell) => spell.source === classId && spell.level === row % 10)
                .map((spell) => spell.name);
            updates.set(`spells${row}`, padded(names, 15));
        }
    }

    if (!same(inventoryShape(build.inventory), inventoryShape(before.inventory))) {
        const data = (item: InventoryItem) => srd.equipment.find((entry) => entry.id === item.srd);
        const armor = build.inventory.find((item) => item.equipped && item.srd !== "shield" && data(item)?.armorClass);
        const shield = build.inventory.some((item) => item.equipped && item.srd === "shield");
        updates.set("armor", `${armor?.name ?? "Sans armure"},${shield ? "Bouclier" : "Sans bouclier"}`);
        const weapons = build.inventory
            .filter((item) => data(item)?.damage)
            .flatMap((item) => [item.name, String(item.quantity)]);
        updates.set("weapons", [...weapons, "-", "1"].join(","));
        updates.set(
            "equipment",
            build.inventory
                .map((item) => (item.quantity > 1 ? `${item.name} (${item.quantity})` : item.name))
                .join(", "),
        );
    }
    for (const coin of ["cp", "sp", "ep", "gp", "pp"] as const) {
        if (build.currency[coin] !== before.currency[coin]) updates.set(coin, String(build.currency[coin]));
    }
    if (build.appearance !== before.appearance) updates.set("appearance", build.appearance || "...");
    if (build.backstory !== before.backstory) updates.set("backstory", build.backstory || "...");
    if (!same(build.hpRolls, before.hpRolls)) {
        const hp = ["0", "", ...build.hpRolls.map(String)];
        const previous = importAidedd(original).file.fields.get("hp")?.split(",") ?? [];
        hp[1] = previous[1] ?? "";
        updates.set("hp", padded(hp, 21));
    }

    return updates.size === 0 ? original : updateCreator(original, updates);
}
