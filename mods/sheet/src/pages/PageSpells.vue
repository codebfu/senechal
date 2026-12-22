<script setup lang="ts">
import { type Coin, type SpellChoice, allSpells, spellData } from "@senechal/character";
import { computed, ref } from "vue";

import { contentVersion } from "../contentVersion";
import { abilityList, className, damageType, terms } from "../labels";
import { d20Expression, damageExpression, signed } from "../rolls";
import { character, evaluated, update } from "../state";
import InventoryTab from "../tabs/InventoryTab.vue";

import { openRule, roll } from "./actions";
import { spellDamage } from "./spells";

const sheet = computed(() => evaluated.value!.sheet);
const build = computed(() => character.value!.build);
const play = computed(() => character.value!.play);
const query = ref("");

const coins: { id: Coin; label: string }[] = [
    { id: "cp", label: "PC" },
    { id: "sp", label: "PA" },
    { id: "ep", label: "PE" },
    { id: "gp", label: "PO" },
    { id: "pp", label: "PP" },
];
const alignments = Object.entries(terms.alignments);

const abilityName = (id: string) => abilityList.find((entry) => entry.id === id)?.name ?? id;

// Spells sorted by level then name, keeping their index in the build for the updates
const spells = computed(() =>
    build.value.spells
        .map((spell, index) => ({ spell, index, data: spellData(spell.srd) }))
        .sort((a, b) => a.spell.level - b.spell.level || a.spell.name.localeCompare(b.spell.name, "fr")),
);

const suggestions = computed(() => {
    const needle = query.value.trim().toLowerCase();
    if (needle.length < 2) return [];
    void contentVersion.value;
    return allSpells()
        .filter((spell) => spell.name.fr?.toLowerCase().includes(needle))
        .slice(0, 8);
});

function addSpell(id: string): void {
    const spell = spellData(id)!;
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

function setText(field: "appearance" | "backstory", value: string): void {
    update((draft) => {
        draft.build[field] = value;
    });
}

function setAlignment(value: string): void {
    update((draft) => {
        draft.build.alignment = value || null;
    });
}

function setLanguages(value: string): void {
    update((draft) => {
        draft.build.languages = value
            .split(",")
            .map((entry) => entry.trim())
            .filter(Boolean);
    });
}

function setCoin(coin: Coin, value: number): void {
    update((draft) => {
        draft.build.currency[coin] = Math.max(0, Math.floor(value || 0));
    });
}

function spellRoll(spell: SpellChoice): void {
    const damage = spellDamage(spell, sheet.value.level);
    if (damage) void roll(damageExpression(damage.dice), `${spell.name} (${damageType(damage.type)})`);
}
</script>

<template>
    <div class="paper-page page-spells">
        <div class="spells-left">
            <div class="casting-row">
                <section class="frame boxed casting">
                    <template v-if="sheet.spellcasting.length > 0">
                        <div v-for="stats of sheet.spellcasting" :key="stats.classId" class="casting-stats">
                            <div class="casting-ability">
                                <span class="value">{{ abilityName(stats.ability) }}</span>
                                <label>Caractéristique d'incantation ({{ className(stats.classId) }})</label>
                            </div>
                            <div class="casting-line">
                                <span class="value">{{
                                    signed(
                                        sheet.abilities[stats.ability as keyof typeof sheet.abilities]?.modifier ?? 0,
                                    )
                                }}</span>
                                <strong>Modificateur d'incantation</strong>
                            </div>
                            <div class="casting-line">
                                <span class="value">{{ stats.dc }}</span>
                                <strong>DD de sauvegarde des sorts</strong>
                            </div>
                            <div class="casting-line">
                                <button
                                    type="button"
                                    class="roll value"
                                    @click="
                                        roll(d20Expression({ bonus: stats.attack, mode: 'normal' }), 'attaque de sort')
                                    "
                                >
                                    {{ signed(stats.attack) }}
                                </button>
                                <strong>Bonus d'attaque de sort</strong>
                            </div>
                        </div>
                    </template>
                    <p v-else class="muted">Pas de classe d'incantation.</p>
                    <p v-if="sheet.flags.includes('cannotCast')" class="error">
                        Armure non maîtrisée : impossible de lancer des sorts.
                    </p>
                </section>
                <section class="frame boxed slots">
                    <h4>Emplacements de sort</h4>
                    <div class="slot-grid">
                        <div v-for="level of 9" :key="level" class="slot-level" :data-slot-level="level">
                            <span>Niveau {{ level }}</span>
                            <span class="slot-total">{{ sheet.spellSlots[level - 1] || "" }}</span>
                            <input
                                v-for="slot of sheet.spellSlots[level - 1] ?? 0"
                                :key="slot"
                                type="checkbox"
                                class="diamond-check"
                                :checked="slot - 1 < (play.slotsUsed[level - 1] ?? 0)"
                                title="Dépensé"
                                @change="toggleSlot(level, slot - 1)"
                            />
                        </div>
                        <div v-if="sheet.pact.count > 0" class="slot-level" data-slot-level="pact">
                            <span>Pacte (niv. {{ sheet.pact.level }})</span>
                            <span class="slot-total">{{ sheet.pact.count }}</span>
                            <input
                                v-for="slot of sheet.pact.count"
                                :key="slot"
                                type="checkbox"
                                class="diamond-check"
                                :checked="slot - 1 < play.pactUsed"
                                title="Dépensé"
                                @change="togglePact(slot - 1)"
                            />
                        </div>
                    </div>
                </section>
            </div>

            <section class="frame boxed spell-list">
                <h4>Sorts mineurs et sorts préparés</h4>
                <table>
                    <thead>
                        <tr>
                            <th>Niveau</th>
                            <th>Nom</th>
                            <th>Temps d'incantation</th>
                            <th>Portée</th>
                            <th title="Concentration, rituel et composantes matérielles requises">C R M</th>
                            <th>Notes</th>
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr
                            v-for="{ spell, index, data } of spells"
                            :key="index"
                            :class="{ 'disabled-entry': spell.disabled }"
                            :data-spell="spell.name"
                        >
                            <td>
                                <input
                                    v-if="spell.level > 0"
                                    type="checkbox"
                                    :checked="spell.prepared !== false"
                                    title="Préparé"
                                    @change="togglePrepared(index)"
                                />
                                {{ spell.level === 0 ? "SM" : spell.level }}
                            </td>
                            <td class="spell-name">
                                <a v-if="spell.srd" href="#" @click.prevent="openRule($event, `spell.${spell.srd}`)">{{
                                    spell.name
                                }}</a>
                                <span v-else>{{ spell.name }} <small class="muted">(à compléter)</small></span>
                                <small v-if="spell.disabled" class="muted"> désactivé à l'import</small>
                            </td>
                            <td>{{ data?.castingTime.fr ?? "" }}</td>
                            <td>{{ data?.range.fr ?? "" }}</td>
                            <td class="crm">
                                <span class="diamond" :class="{ on: data?.concentration }" title="Concentration"></span
                                >C <span class="diamond" :class="{ on: data?.ritual }" title="Rituel"></span>R
                                <span
                                    class="diamond"
                                    :class="{ on: data?.components.includes('M') }"
                                    title="Composante matérielle"
                                ></span
                                >M
                            </td>
                            <td>
                                <button
                                    v-if="spellDamage(spell, sheet.level)"
                                    type="button"
                                    class="roll"
                                    @click="spellRoll(spell)"
                                >
                                    {{ spellDamage(spell, sheet.level)!.dice }}
                                </button>
                                <small class="muted">
                                    {{ spell.source === "feat" ? "don" : spell.source ? className(spell.source) : "" }}
                                </small>
                            </td>
                            <td>
                                <button type="button" class="remove" title="Retirer" @click="removeSpell(index)">
                                    ✕
                                </button>
                            </td>
                        </tr>
                    </tbody>
                </table>
                <div class="row">
                    <input
                        v-model="query"
                        type="search"
                        placeholder="Ajouter un sort du SRD…"
                        data-testid="spell-search"
                    />
                    <button v-for="spell of suggestions" :key="spell.id" type="button" @click="addSpell(spell.id)">
                        {{ spell.name.fr }} ({{ spell.level }})
                    </button>
                </div>
            </section>
        </div>

        <div class="spells-right">
            <section class="frame boxed" id="sheet-notes">
                <h4>Aspect</h4>
                <textarea
                    rows="4"
                    :value="build.appearance"
                    data-testid="appearance"
                    @change="setText('appearance', ($event.target as HTMLTextAreaElement).value)"
                ></textarea>
            </section>
            <section class="frame boxed">
                <h4>Passé et personnalité</h4>
                <textarea
                    rows="7"
                    :value="build.backstory"
                    data-testid="backstory"
                    @change="setText('backstory', ($event.target as HTMLTextAreaElement).value)"
                ></textarea>
                <label class="field-label">Alignement</label>
                <select
                    :value="build.alignment ?? ''"
                    data-testid="alignment"
                    @change="setAlignment(($event.target as HTMLSelectElement).value)"
                >
                    <option value="">—</option>
                    <option v-for="[id, label] of alignments" :key="id" :value="id">{{ label }}</option>
                </select>
            </section>
            <section class="frame boxed">
                <h4>Langues</h4>
                <input
                    type="text"
                    :value="build.languages.join(', ')"
                    title="Séparées par des virgules"
                    data-testid="languages"
                    @change="setLanguages(($event.target as HTMLInputElement).value)"
                />
            </section>
            <section class="frame boxed" id="sheet-inventory">
                <h4>Équipement</h4>
                <InventoryTab />
            </section>
            <section class="frame boxed coins">
                <h4>Pièces</h4>
                <div class="coin-row">
                    <label v-for="coin of coins" :key="coin.id">
                        {{ coin.label }}
                        <input
                            type="number"
                            min="0"
                            :value="build.currency[coin.id]"
                            :data-coin="coin.id"
                            @change="setCoin(coin.id, Number(($event.target as HTMLInputElement).value))"
                        />
                    </label>
                </div>
            </section>
        </div>
    </div>
</template>
