<script setup lang="ts">
import { type SpellChoice, allSpells, spellData } from "@senechal/character";
import { computed, ref } from "vue";

import { contentVersion } from "../contentVersion";
import { ORDINALS, className, damageType } from "../labels";
import { d20Expression, damageExpression, signed } from "../rolls";
import { character, evaluated, update, useApi } from "../state";

const sheet = computed(() => evaluated.value!.sheet);
const play = computed(() => character.value!.play);
const spellsById = { get: (id: string) => spellData(id) };
const query = ref("");
const error = ref("");

const levels = computed(() => {
    const groups = new Map<number, { spell: SpellChoice; index: number }[]>();
    character.value!.build.spells.forEach((spell, index) => {
        groups.set(spell.level, [...(groups.get(spell.level) ?? []), { spell, index }]);
    });
    return [...groups.entries()].sort(([a], [b]) => a - b);
});

const suggestions = computed(() => {
    const needle = query.value.trim().toLowerCase();
    if (needle.length < 2) return [];
    void contentVersion.value;
    return allSpells()
        .filter((spell) => spell.name.fr?.toLowerCase().includes(needle))
        .slice(0, 8);
});

function addSpell(id: string): void {
    const spell = spellsById.get(id)!;
    update((draft) => {
        if (draft.build.spells.some((entry) => entry.srd === id)) return;
        draft.build.spells.push({
            name: spell.name.fr ?? id,
            srd: id,
            level: spell.level,
            source: draft.build.classes[0]?.id ?? null,
            prepared: true,
        });
    });
    query.value = "";
}

function removeSpell(index: number): void {
    update((draft) => {
        draft.build.spells.splice(index, 1);
    });
}

function togglePrepared(index: number): void {
    update((draft) => {
        const spell = draft.build.spells[index]!;
        spell.prepared = !spell.prepared;
    });
}

function toggleSlot(level: number, slot: number): void {
    update((draft) => {
        const used = draft.play.slotsUsed[level - 1] ?? 0;
        draft.play.slotsUsed[level - 1] = slot < used ? slot : slot + 1;
    });
}

function togglePact(slot: number): void {
    update((draft) => {
        draft.play.pactUsed = slot < draft.play.pactUsed ? slot : slot + 1;
    });
}

async function roll(expression: string, label: string): Promise<void> {
    error.value = "";
    try {
        await useApi().dice.roll(expression, { label: `${character.value!.build.name} : ${label}` });
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    }
}

function openRule(event: MouseEvent, id: string | undefined): void {
    if (!id) return;
    useApi().compendium.openRuleAt(`senechal.srd-2024/spell.${id}`, event.clientX, event.clientY);
}

function spellDamage(spell: SpellChoice): { dice: string; type: string } | null {
    const data = spell.srd ? spellsById.get(spell.srd) : undefined;
    const damage = data?.damage;
    if (!damage) return null;
    const byLevel = damage.damage_at_character_level ?? damage.damage_at_slot_level;
    if (!byLevel) return null;
    const key = damage.damage_at_character_level
        ? Object.keys(byLevel)
              .map(Number)
              .filter((level) => level <= sheet.value.level)
              .sort((a, b) => b - a)[0]
        : Number(Object.keys(byLevel)[0]);
    const dice = key === undefined ? undefined : byLevel[String(key)];
    return dice ? { dice: dice.replace(/\s*\+\s*MOD/i, ""), type: damage.damage_type?.index ?? "" } : null;
}
</script>

<template>
    <div class="spells-tab">
        <p v-if="error" class="error">{{ error }}</p>
        <div v-for="stats of sheet.spellcasting" :key="stats.classId" class="row">
            <strong>{{ className(stats.classId) }}</strong>
            <span>DD des sorts {{ stats.dc }}</span>
            <button
                type="button"
                class="roll"
                @click="roll(d20Expression({ bonus: stats.attack, mode: 'normal' }), 'attaque de sort')"
            >
                attaque {{ signed(stats.attack) }}
            </button>
        </div>
        <p v-if="sheet.flags.includes('cannotCast')" class="error">
            Armure non maîtrisée : impossible de lancer des sorts.
        </p>

        <h3>Emplacements</h3>
        <div class="row">
            <template v-for="(count, index) of sheet.spellSlots" :key="index">
                <span v-if="count > 0" class="box" :data-slot-level="index + 1">
                    {{ ORDINALS[index + 1] }} :
                    <input
                        v-for="slot of count"
                        :key="slot"
                        type="checkbox"
                        :checked="slot - 1 < (play.slotsUsed[index] ?? 0)"
                        :title="'dépensé'"
                        @change="toggleSlot(index + 1, slot - 1)"
                    />
                </span>
            </template>
            <span v-if="sheet.pact.count > 0" class="box" data-slot-level="pact">
                Pacte ({{ ORDINALS[sheet.pact.level] }}) :
                <input
                    v-for="slot of sheet.pact.count"
                    :key="slot"
                    type="checkbox"
                    :checked="slot - 1 < play.pactUsed"
                    @change="togglePact(slot - 1)"
                />
            </span>
            <span v-if="sheet.spellSlots.every((count) => count === 0) && sheet.pact.count === 0" class="muted"
                >Aucun emplacement.</span
            >
        </div>

        <h3>Sorts</h3>
        <div class="row">
            <input v-model="query" type="search" placeholder="Ajouter un sort du SRD…" data-testid="spell-search" />
            <button v-for="spell of suggestions" :key="spell.id" type="button" @click="addSpell(spell.id)">
                {{ spell.name.fr }} ({{ spell.level }})
            </button>
        </div>
        <div v-for="[level, entries] of levels" :key="level">
            <h4>{{ ORDINALS[level] }}</h4>
            <table>
                <tbody>
                    <tr
                        v-for="{ spell, index } of entries"
                        :key="index"
                        :class="{ 'disabled-entry': spell.disabled }"
                        :data-spell="spell.name"
                    >
                        <td>
                            <input
                                v-if="level > 0"
                                type="checkbox"
                                :checked="spell.prepared !== false"
                                title="Préparé"
                                @change="togglePrepared(index)"
                            />
                        </td>
                        <td>
                            <a v-if="spell.srd" href="#" @click.prevent="openRule($event, spell.srd)">{{
                                spell.name
                            }}</a>
                            <span v-else>{{ spell.name }} <small class="muted">(à compléter)</small></span>
                            <small v-if="spell.disabled" class="muted"> désactivé à l'import</small>
                            <small v-if="spell.srd && spellsById.get(spell.srd)?.concentration" class="muted">
                                · concentration</small
                            >
                            <small v-if="spell.srd && spellsById.get(spell.srd)?.ritual" class="muted"> · rituel</small>
                        </td>
                        <td>
                            <button
                                v-if="spellDamage(spell)"
                                type="button"
                                class="roll"
                                @click="
                                    roll(
                                        damageExpression(spellDamage(spell)!.dice),
                                        `${spell.name} (${damageType(spellDamage(spell)!.type)})`,
                                    )
                                "
                            >
                                {{ spellDamage(spell)!.dice }}
                            </button>
                        </td>
                        <td class="muted">
                            {{ spell.source === "feat" ? "don" : spell.source ? className(spell.source) : "" }}
                        </td>
                        <td><button type="button" title="Retirer" @click="removeSpell(index)">✕</button></td>
                    </tr>
                </tbody>
            </table>
        </div>
    </div>
</template>
