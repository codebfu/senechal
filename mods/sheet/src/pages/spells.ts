// Spell helpers shared by the weapons table (cantrips) and the spells page.
import { type SpellChoice, spellData } from "@senechal/character";
import type { Sheet } from "@senechal/rules-5e";

/** Damage dice of a spell at the character's level (cantrips) or at its base slot level. */
export function spellDamage(spell: SpellChoice, level: number): { dice: string; type: string } | null {
    const damage = spell.srd ? spellData(spell.srd)?.damage : undefined;
    if (!damage) return null;
    const byLevel = damage.damage_at_character_level ?? damage.damage_at_slot_level;
    if (!byLevel) return null;
    const key = damage.damage_at_character_level
        ? Object.keys(byLevel)
              .map(Number)
              .filter((entry) => entry <= level)
              .sort((a, b) => b - a)[0]
        : Number(Object.keys(byLevel)[0]);
    const dice = key === undefined ? undefined : byLevel[String(key)];
    return dice ? { dice: dice.replace(/\s*\+\s*MOD/i, ""), type: damage.damage_type?.index ?? "" } : null;
}

/** Spellcasting statistics of the class that grants the spell (the first spellcasting class otherwise). */
export function castingFor(sheet: Sheet, spell: SpellChoice): Sheet["spellcasting"][number] | undefined {
    return sheet.spellcasting.find((stats) => stats.classId === spell.source) ?? sheet.spellcasting[0];
}
