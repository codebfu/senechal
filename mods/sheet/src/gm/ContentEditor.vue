<script setup lang="ts">
// Homebrew content editor (DM): spells, items, creatures, feats, species, backgrounds, subclasses and classes,
// with effects on the characters using them, and JSON pack import / export.
import {
    HOMEBREW_KINDS,
    HOMEBREW_LABELS,
    type Homebrew,
    type HomebrewKind,
    type HomebrewMonster,
    SAVE_ABILITIES,
    abilityName,
    blankMonster,
    homebrewId,
    mergePack,
    monsterFrom,
    parsePack,
} from "@senechal/character";
import { type Ability, type Effect, type ModifierOp, CLASSES } from "@senechal/rules-5e";
import { type MonsterAction, label, srd } from "@senechal/srd-data";
import { computed, ref } from "vue";

import { content } from "../content";
import { className, damageType, effectOps, effectTargets, terms } from "../labels";
import { useApi } from "../state";

import { closeTool } from "./tools";

const Modal = useApi().components.Modal;
const entries = computed(() => content.data.value.entries);
const kind = ref<HomebrewKind>("spell");
const listed = computed(() =>
    entries.value.filter((entry) => entry.kind === kind.value).sort((a, b) => a.name.localeCompare(b.name, "fr")),
);
const editing = ref<Homebrew | null>(null);
const message = ref("");
const DAMAGE_TYPES = Object.keys(terms.damageTypes);
const SCHOOLS = [
    "abjuration",
    "conjuration",
    "divination",
    "enchantment",
    "evocation",
    "illusion",
    "necromancy",
    "transmutation",
];

function taken(): Set<string> {
    return new Set(entries.value.map((entry) => entry.id));
}

function create(): void {
    const name = `Nouveau ${HOMEBREW_LABELS[kind.value].toLowerCase()}`;
    const id = homebrewId(name, taken());
    const base = { id, name, description: "", effects: [] as Effect[] };
    const k = kind.value;
    if (k === "spell") {
        editing.value = {
            ...base,
            kind: k,
            level: 1,
            school: "evocation",
            classes: [],
            ritual: false,
            concentration: false,
            castingTime: "1 action",
            range: "18 m",
            duration: "instantanée",
            attack: null,
            save: null,
            damage: null,
            higherDice: null,
        };
    } else if (k === "item") {
        editing.value = {
            ...base,
            kind: k,
            category: "magic",
            weight: 0,
            cost: 0,
            damage: null,
            properties: [],
            ranged: false,
            armor: null,
            attunement: false,
        };
    } else if (k === "monster") editing.value = blankMonster(name, id);
    else editing.value = { ...base, kind: k, ...(k === "class" ? { hitDie: 8 } : {}) };
}

// Duplicate an SRD creature, then edit it
const monsterQuery = ref("");
const monsterMatches = computed(() => {
    const needle = monsterQuery.value.trim().toLowerCase();
    if (needle.length < 2) return [];
    return srd.monsters.filter((monster) => label(monster.name).toLowerCase().includes(needle)).slice(0, 8);
});

function duplicate(id: string): void {
    const monster = srd.monsters.find((entry) => entry.id === id)!;
    const name = `${label(monster.name)} (variante)`;
    editing.value = monsterFrom(monster, name, homebrewId(name, taken()));
    monsterQuery.value = "";
}

function edit(entry: Homebrew): void {
    editing.value = JSON.parse(JSON.stringify(entry)) as Homebrew;
}

function save(): void {
    const entry = editing.value;
    if (entry === null || entry.name.trim() === "") return;
    if (entry.kind === "monster") entry.statBlock.name = { fr: entry.name, en: null };
    content.write((pack) => {
        const index = pack.entries.findIndex((existing) => existing.id === entry.id);
        if (index === -1) pack.entries.push(entry);
        else pack.entries[index] = entry;
    });
    message.value = `« ${entry.name} » enregistré.`;
    editing.value = null;
}

async function remove(entry: Homebrew): Promise<void> {
    const ok = await useApi().ui.modals.confirm("Supprimer", `Supprimer « ${entry.name} » ?`);
    if (ok !== true) return;
    content.write((pack) => {
        pack.entries = pack.entries.filter((existing) => existing.id !== entry.id);
    });
}

// Effects
const effectTarget = ref("ac");
const effectOp = ref<ModifierOp>("add");
const effectValue = ref(1);
const effectText = ref("");

function addEffect(): void {
    const entry = editing.value;
    if (entry === null) return;
    const valueless = effectOp.value === "advantage" || effectOp.value === "disadvantage";
    entry.effects.push({
        id: `effet-${entry.effects.length + 1}`,
        name: entry.name,
        modifiers: [
            {
                target: effectTarget.value,
                op: effectOp.value,
                ...(valueless ? {} : { value: effectValue.value }),
                ...(effectText.value.trim() === "" ? {} : { text: effectText.value.trim() }),
            },
        ],
    });
    effectText.value = "";
}

function describe(effect: Effect): string {
    return effect.modifiers
        .map((mod) => {
            const target = effectTargets.find((entry) => entry.id === mod.target)?.label ?? mod.target;
            const op = effectOps.find((entry) => entry.id === mod.op)?.label ?? mod.op;
            return `${target} : ${op}${mod.value === undefined ? "" : ` ${mod.value}`}${mod.text ? ` (${mod.text})` : ""}`;
        })
        .join(", ");
}

// Spell and item damage toggles
function toggleDamage(entry: { damage: { dice: string; type: string } | null }): void {
    entry.damage = entry.damage === null ? { dice: "1d6", type: "fire" } : null;
}

function toggleArmor(entry: Homebrew): void {
    if (entry.kind !== "item") return;
    entry.armor = entry.armor === null ? { type: "light", base: 11 } : null;
}

function setSave(entry: Homebrew, value: string): void {
    if (entry.kind === "spell") entry.save = value === "" ? null : (value as Ability);
}

// Creature stat block
const monsterEntry = computed(() => (editing.value?.kind === "monster" ? (editing.value as HomebrewMonster) : null));
const actions = computed(() => monsterEntry.value?.statBlock.sections.actions ?? []);

function listText(list: string[]): string {
    return list.join(", ");
}

function setList(
    target: "resistances" | "immunities" | "vulnerabilities" | "conditionImmunities",
    value: string,
): void {
    const entry = monsterEntry.value;
    if (entry === null) return;
    entry.statBlock[target] = value
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part !== "");
}

function addAction(): void {
    const entry = monsterEntry.value;
    if (entry === null) return;
    const action: MonsterAction = {
        name: { fr: "Nouvelle action", en: null },
        text: { fr: "", en: null },
        attackBonus: 4,
        damage: [{ damage_type: { index: "slashing", name: "Slashing" }, damage_dice: "1d6+2" }],
        dc: null,
        usage: null,
    };
    entry.statBlock.sections.actions = [...actions.value, action];
}

function removeAction(index: number): void {
    const entry = monsterEntry.value;
    if (entry === null) return;
    entry.statBlock.sections.actions = actions.value.filter((_, position) => position !== index);
}

function setActionKind(action: MonsterAction, mode: string): void {
    if (mode === "attack") {
        action.attackBonus = action.attackBonus ?? 4;
        action.dc = null;
    } else {
        action.attackBonus = null;
        action.dc = action.dc ?? {
            dc_type: { index: "dex", name: "DEX" },
            dc_value: 13,
            success_type: "half",
        };
    }
}

function damageOf(action: MonsterAction): { damage_type?: { index: string; name: string }; damage_dice?: string } {
    if (action.damage === null || action.damage.length === 0) {
        action.damage = [{ damage_type: { index: "slashing", name: "Slashing" }, damage_dice: "1d6" }];
    }
    return action.damage[0]!;
}

function setDamageType(action: MonsterAction, type: string): void {
    damageOf(action).damage_type = { index: type, name: type };
}

// Import / export
const fileInput = ref<HTMLInputElement>();

function exportPack(): void {
    const blob = new Blob([JSON.stringify(content.data.value, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "contenu-senechal.json";
    link.click();
    URL.revokeObjectURL(link.href);
}

async function importPack(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file === undefined) return;
    try {
        const incoming = parsePack(await file.text());
        let result = { added: 0, replaced: 0 };
        content.write((pack) => {
            const merged = mergePack(pack, incoming);
            result = merged;
            return merged.pack;
        });
        message.value = `${result.added} ajouté(s), ${result.replaced} remplacé(s).`;
    } catch (err) {
        message.value = err instanceof Error ? err.message : String(err);
    } finally {
        if (fileInput.value) fileInput.value.value = "";
    }
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-tool-modal" @close="closeTool">
        <template #header="{ dragStart, dragEnd }">
            <div class="tool-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <h2>Contenu maison</h2>
                <button type="button" class="tool-close" title="Fermer" @click="closeTool">✕</button>
            </div>
        </template>
        <div id="senechal-content" class="tool-body">
            <p v-if="message" class="muted" data-testid="content-message">{{ message }}</p>
            <div class="row">
                <select v-model="kind" data-field="kind">
                    <option v-for="entry of HOMEBREW_KINDS" :key="entry" :value="entry">
                        {{ HOMEBREW_LABELS[entry] }}
                    </option>
                </select>
                <button type="button" data-action="create" @click="create">Créer</button>
                <template v-if="kind === 'monster'">
                    <input v-model="monsterQuery" placeholder="Dupliquer une créature du SRD…" data-field="duplicate" />
                </template>
                <span class="spacer" />
                <button type="button" @click="exportPack">Exporter (JSON)</button>
                <button type="button" @click="fileInput?.click()">Importer…</button>
                <input
                    ref="fileInput"
                    type="file"
                    accept=".json"
                    hidden
                    data-testid="content-import"
                    @change="importPack"
                />
            </div>
            <div v-if="monsterMatches.length > 0" class="row">
                <button
                    v-for="monster of monsterMatches"
                    :key="monster.id"
                    type="button"
                    @click="duplicate(monster.id)"
                >
                    {{ label(monster.name) }} (FP {{ monster.cr }})
                </button>
            </div>

            <table v-if="!editing">
                <tr v-for="entry of listed" :key="entry.id" :data-entry="entry.name">
                    <td>{{ entry.name }}</td>
                    <td class="muted">{{ entry.id }}</td>
                    <td>
                        <button type="button" @click="edit(entry)">Modifier</button>
                        <button type="button" @click="remove(entry)">Supprimer</button>
                    </td>
                </tr>
                <tr v-if="listed.length === 0">
                    <td class="muted">Aucun contenu de ce type.</td>
                </tr>
            </table>

            <form v-else class="editor" @submit.prevent="save">
                <div class="row">
                    <label>Nom <input v-model="editing.name" data-field="name" required /></label>
                    <span class="muted">{{ HOMEBREW_LABELS[editing.kind] }} · {{ editing.id }}</span>
                </div>

                <template v-if="editing.kind === 'spell'">
                    <div class="row">
                        <label>Niveau <input v-model.number="editing.level" type="number" min="0" max="9" /></label>
                        <label>
                            École
                            <select v-model="editing.school">
                                <option v-for="school of SCHOOLS" :key="school" :value="school">{{ school }}</option>
                            </select>
                        </label>
                        <label><input v-model="editing.concentration" type="checkbox" /> concentration</label>
                        <label><input v-model="editing.ritual" type="checkbox" /> rituel</label>
                    </div>
                    <div class="row">
                        <label>Incantation <input v-model="editing.castingTime" /></label>
                        <label>Portée <input v-model="editing.range" /></label>
                        <label>Durée <input v-model="editing.duration" /></label>
                    </div>
                    <div class="row">
                        <label>
                            Classes
                            <select v-model="editing.classes" multiple size="3">
                                <option v-for="klass of Object.keys(CLASSES)" :key="klass" :value="klass">
                                    {{ className(klass) }}
                                </option>
                            </select>
                        </label>
                        <label>
                            Attaque
                            <select v-model="editing.attack">
                                <option :value="null">aucune</option>
                                <option value="melee">au corps à corps</option>
                                <option value="ranged">à distance</option>
                            </select>
                        </label>
                        <label>
                            Sauvegarde
                            <select
                                :value="editing.save ?? ''"
                                @change="setSave(editing!, ($event.target as HTMLSelectElement).value)"
                            >
                                <option value="">aucune</option>
                                <option v-for="ability of SAVE_ABILITIES" :key="ability" :value="ability">
                                    {{ abilityName(ability) }}
                                </option>
                            </select>
                        </label>
                    </div>
                    <div class="row">
                        <label
                            ><input
                                type="checkbox"
                                :checked="editing.damage !== null"
                                @change="toggleDamage(editing as never)"
                            />
                            dégâts</label
                        >
                        <template v-if="editing.damage">
                            <input v-model="editing.damage.dice" placeholder="3d8" data-field="damage-dice" />
                            <select v-model="editing.damage.type">
                                <option v-for="type of DAMAGE_TYPES" :key="type" :value="type">
                                    {{ damageType(type) }}
                                </option>
                            </select>
                            <label>
                                par niveau supérieur
                                <input
                                    :value="editing.higherDice ?? ''"
                                    placeholder="1d8"
                                    @input="
                                        editing.higherDice = ($event.target as HTMLInputElement).value.trim() || null
                                    "
                                />
                            </label>
                        </template>
                    </div>
                </template>

                <template v-if="editing.kind === 'item'">
                    <div class="row">
                        <label>
                            Catégorie
                            <select v-model="editing.category">
                                <option value="weapon">arme</option>
                                <option value="armor">armure</option>
                                <option value="shield">bouclier</option>
                                <option value="gear">équipement</option>
                                <option value="magic">objet magique</option>
                            </select>
                        </label>
                        <label
                            >Poids (lb) <input v-model.number="editing.weight" type="number" min="0" step="0.5"
                        /></label>
                        <label>Prix (po) <input v-model.number="editing.cost" type="number" min="0" /></label>
                        <label><input v-model="editing.attunement" type="checkbox" /> harmonisation</label>
                    </div>
                    <div v-if="editing.category === 'weapon'" class="row">
                        <label
                            ><input
                                type="checkbox"
                                :checked="editing.damage !== null"
                                @change="toggleDamage(editing as never)"
                            />
                            dégâts</label
                        >
                        <template v-if="editing.damage">
                            <input v-model="editing.damage.dice" placeholder="1d8" />
                            <select v-model="editing.damage.type">
                                <option v-for="type of DAMAGE_TYPES" :key="type" :value="type">
                                    {{ damageType(type) }}
                                </option>
                            </select>
                        </template>
                        <label><input v-model="editing.ranged" type="checkbox" /> à distance</label>
                        <label>
                            Propriétés
                            <input
                                :value="editing.properties.join(', ')"
                                placeholder="finesse, light"
                                @change="
                                    editing.properties = ($event.target as HTMLInputElement).value
                                        .split(',')
                                        .map((part) => part.trim())
                                        .filter(Boolean)
                                "
                            />
                        </label>
                    </div>
                    <div v-if="editing.category === 'armor'" class="row">
                        <label
                            ><input type="checkbox" :checked="editing.armor !== null" @change="toggleArmor(editing!)" />
                            CA</label
                        >
                        <template v-if="editing.armor">
                            <select v-model="editing.armor.type">
                                <option value="light">légère</option>
                                <option value="medium">intermédiaire</option>
                                <option value="heavy">lourde</option>
                            </select>
                            <input v-model.number="editing.armor.base" type="number" min="10" max="20" />
                        </template>
                    </div>
                </template>

                <template v-if="monsterEntry">
                    <div class="row">
                        <label
                            >CA <input v-model.number="monsterEntry.statBlock.ac" type="number" data-field="ac"
                        /></label>
                        <label
                            >PV <input v-model.number="monsterEntry.statBlock.hp" type="number" data-field="hp"
                        /></label>
                        <label
                            >FP <input v-model.number="monsterEntry.statBlock.cr" type="number" step="0.125" min="0"
                        /></label>
                        <label>PX <input v-model.number="monsterEntry.statBlock.xp" type="number" min="0" /></label>
                        <label
                            >Initiative <input v-model.number="monsterEntry.statBlock.initiative" type="number"
                        /></label>
                    </div>
                    <div class="row">
                        <label v-for="ability of SAVE_ABILITIES" :key="ability">
                            {{ terms.abilityAbbreviations[ability] }}
                            <input
                                v-model.number="monsterEntry.statBlock.abilities[ability]"
                                type="number"
                                class="short"
                            />
                        </label>
                    </div>
                    <div class="row">
                        <label>
                            Résistances
                            <input
                                :value="listText(monsterEntry.statBlock.resistances)"
                                @change="setList('resistances', ($event.target as HTMLInputElement).value)"
                            />
                        </label>
                        <label>
                            Immunités
                            <input
                                :value="listText(monsterEntry.statBlock.immunities)"
                                @change="setList('immunities', ($event.target as HTMLInputElement).value)"
                            />
                        </label>
                        <label>
                            Immunités aux états
                            <input
                                :value="listText(monsterEntry.statBlock.conditionImmunities)"
                                @change="setList('conditionImmunities', ($event.target as HTMLInputElement).value)"
                            />
                        </label>
                    </div>
                    <h4>Actions</h4>
                    <div v-for="(action, index) of actions" :key="index" class="row action">
                        <input v-model="action.name.fr" placeholder="Nom" />
                        <select
                            :value="action.attackBonus === null ? 'save' : 'attack'"
                            @change="setActionKind(action, ($event.target as HTMLSelectElement).value)"
                        >
                            <option value="attack">attaque</option>
                            <option value="save">sauvegarde</option>
                        </select>
                        <template v-if="action.attackBonus !== null">
                            bonus <input v-model.number="action.attackBonus" type="number" class="short" />
                        </template>
                        <template v-else-if="action.dc">
                            <select v-model="action.dc.dc_type.index">
                                <option v-for="ability of SAVE_ABILITIES" :key="ability" :value="ability">
                                    {{ abilityName(ability) }}
                                </option>
                            </select>
                            DD <input v-model.number="action.dc.dc_value" type="number" class="short" />
                            <label
                                ><input
                                    type="checkbox"
                                    :checked="action.dc.success_type === 'half'"
                                    @change="
                                        action.dc.success_type = action.dc.success_type === 'half' ? 'none' : 'half'
                                    "
                                />
                                ½</label
                            >
                        </template>
                        dégâts <input v-model="damageOf(action).damage_dice" class="short" />
                        <select
                            :value="damageOf(action).damage_type?.index"
                            @change="setDamageType(action, ($event.target as HTMLSelectElement).value)"
                        >
                            <option v-for="type of DAMAGE_TYPES" :key="type" :value="type">
                                {{ damageType(type) }}
                            </option>
                        </select>
                        <button type="button" @click="removeAction(index)">✕</button>
                    </div>
                    <button type="button" @click="addAction">Ajouter une action</button>
                </template>

                <div v-if="editing.kind === 'subclass'" class="row">
                    <label>
                        Classe
                        <select v-model="editing.parent">
                            <option v-for="klass of Object.keys(CLASSES)" :key="klass" :value="klass">
                                {{ className(klass) }}
                            </option>
                        </select>
                    </label>
                </div>
                <div v-if="editing.kind === 'class'" class="row">
                    <label
                        >Dé de vie d<input
                            v-model.number="editing.hitDie"
                            type="number"
                            min="6"
                            max="12"
                            step="2"
                            class="short"
                    /></label>
                    <span class="muted"
                        >Une classe maison sert de référence : son calcul (emplacements, aptitudes) reste à la
                        main.</span
                    >
                </div>

                <label class="block">
                    Description
                    <textarea v-model="editing.description" rows="4" />
                </label>

                <h4>Effets sur le personnage</h4>
                <ul>
                    <li v-for="(effect, index) of editing.effects" :key="effect.id">
                        {{ describe(effect) }}
                        <button type="button" @click="editing.effects.splice(index, 1)">✕</button>
                    </li>
                </ul>
                <div class="row">
                    <select v-model="effectTarget">
                        <option v-for="target of effectTargets" :key="target.id" :value="target.id">
                            {{ target.label }}
                        </option>
                        <option value="defense.resistance">Résistance (type en texte)</option>
                        <option value="defense.immunity">Immunité (type en texte)</option>
                    </select>
                    <select v-model="effectOp">
                        <option v-for="op of effectOps" :key="op.id" :value="op.id">{{ op.label }}</option>
                        <option value="flag">indicateur</option>
                    </select>
                    <input v-model.number="effectValue" type="number" class="short" />
                    <input v-model="effectText" placeholder="texte (ex. fire)" class="short" />
                    <button type="button" @click="addEffect">Ajouter l'effet</button>
                </div>

                <div class="row">
                    <button type="submit" data-action="save">Enregistrer</button>
                    <button type="button" @click="editing = null">Annuler</button>
                </div>
            </form>
        </div>
    </component>
</template>
