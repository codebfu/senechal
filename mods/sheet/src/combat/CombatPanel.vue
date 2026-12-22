<script setup lang="ts">
// DM combat panel: initiative order with HP, AC and conditions, attacks and saves of the acting combatant,
// requests waiting for the players, and the log of what the automation did.
import type { GlobalId } from "@planarally/mod-api";
import {
    type DamagePart,
    SAVE_ABILITIES,
    abilityName,
    appliedDamage,
    evaluate,
    spellDamage,
    usableSpells,
    waitingTargets,
} from "@senechal/character";
import { type Ability, type Condition, type RollMode, grantTemporary, heal } from "@senechal/rules-5e";
import { computed, onMounted, onUnmounted, reactive, ref, watch } from "vue";

import { conditionList, damageType, terms } from "../labels";
import { useApi } from "../state";

import {
    type AttackOption,
    type Combatant,
    applyDamage,
    applyLine,
    askSave,
    attack,
    attackLines,
    changeHp,
    combatants,
    concentrate,
    conditionName,
    endConcentration,
    linkCreature,
    notices,
    panelOpen,
    refreshCombatants,
    rollDamage,
    rollInitiative,
    rollInstead,
    spendSpellSlot,
    toggleCondition,
} from "./gm";
import { combatLog } from "./store";

const game = useApi();
const Modal = game.components.Modal;
const initiative = game.systemsState.initiative.reactive;
const error = ref("");

let timer: ReturnType<typeof setInterval> | undefined;
onMounted(() => {
    void refreshCombatants();
    timer = setInterval(() => void refreshCombatants(), 3000);
});
onUnmounted(() => clearInterval(timer));
watch(
    () => initiative.locationData.length,
    () => void refreshCombatants(),
);

// Targets ticked in the list
const targets = reactive(new Set<GlobalId>());
const targetList = computed(() =>
    combatants.value.filter((entry) => targets.has(entry.shape)).map((entry) => entry.shape),
);

function toggleTarget(shape: GlobalId): void {
    if (targets.has(shape)) targets.delete(shape);
    else targets.add(shape);
}

// Acting combatant: the one whose turn it is, unless the DM picks another
const chosenActor = ref<GlobalId | null>(null);
const actor = computed<Combatant | undefined>(
    () =>
        combatants.value.find((entry) => entry.shape === chosenActor.value) ??
        combatants.value.find((entry) => entry.active),
);
watch(
    () => initiative.turnCounter,
    () => {
        chosenActor.value = null;
    },
);

const situational = ref<RollMode>("normal");

async function guard(action: () => Promise<unknown> | unknown): Promise<void> {
    error.value = "";
    try {
        await action();
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    }
}

// HP and conditions
const amounts = reactive<Record<string, number | null>>({});
const damageTypes = reactive<Record<string, string>>({});
const newCondition = reactive<Record<string, Condition | "">>({});
const newRounds = reactive<Record<string, number | null>>({});
const DAMAGE_TYPES = Object.keys(terms.damageTypes);

function hurt(shape: GlobalId): void {
    const amount = amounts[shape];
    if (!amount || amount <= 0) return;
    applyDamage(shape, [{ amount, type: damageTypes[shape] ?? "untyped" }]);
    amounts[shape] = null;
}

function healing(shape: GlobalId, temporary = false): void {
    const amount = amounts[shape];
    if (!amount || amount <= 0) return;
    changeHp(shape, (hp) => (temporary ? grantTemporary(hp, amount) : heal(hp, amount)));
    amounts[shape] = null;
}

function addCondition(shape: GlobalId): void {
    const condition = newCondition[shape];
    if (condition === undefined || condition === "") return;
    toggleCondition(shape, condition, true, newRounds[shape] ?? undefined);
    newCondition[shape] = "";
    newRounds[shape] = null;
}

// Actions of the acting combatant
interface SpellOption {
    id: string;
    name: string;
    level: number;
    attack: boolean;
    concentration: boolean;
}

const weaponOptions = computed<AttackOption[]>(() => {
    const current = actor.value;
    if (current?.kind === "creature") {
        return current
            .creatureSheet!.actions.filter((action) => action.attackBonus !== null)
            .map((action) => ({
                name: action.name,
                bonus: action.attackBonus! + current.creatureSheet!.attack.bonus,
                damage: action.damage,
                kind: "weapon",
            }));
    }
    if (current?.kind === "character") {
        return evaluate(current.character!).attacks.map((entry) => ({
            name: entry.name,
            bonus: entry.attackBonus,
            damage: [{ dice: entry.damage.replace(/\s+/g, ""), type: entry.damageType }],
            kind: "weapon",
        }));
    }
    return [];
});

const saveActions = computed(() =>
    actor.value?.kind === "creature"
        ? actor.value.creatureSheet!.actions.filter((action) => action.save !== null && action.attackBonus === null)
        : [],
);

const spells = computed<SpellOption[]>(() =>
    actor.value?.kind === "character" ? usableSpells(actor.value.character!) : [],
);
const spellSlot = reactive<Record<string, number>>({});
const spellAbility = reactive<Record<string, Ability>>({});
const spellHalf = reactive<Record<string, boolean>>({});

const casting = computed(() => evaluate(actor.value!.character!).sheet.spellcasting[0]);

async function useWeapon(option: AttackOption): Promise<void> {
    const current = actor.value;
    if (current === undefined || targetList.value.length === 0) {
        error.value = "Coche au moins une cible dans la liste.";
        return;
    }
    await guard(() => attack(current, option, targetList.value, situational.value));
}

const failCondition = ref<Condition | "">("");
const failRounds = ref<number | null>(null);

function conditionOnFail(): { id: Condition; rounds?: number } | undefined {
    if (failCondition.value === "") return undefined;
    return { id: failCondition.value, ...(failRounds.value ? { rounds: failRounds.value } : {}) };
}

async function useSave(name: string, ability: Ability, dc: number, parts: DamagePart[], half: boolean): Promise<void> {
    const current = actor.value;
    if (current === undefined || targetList.value.length === 0) {
        error.value = "Coche au moins une cible dans la liste.";
        return;
    }
    const shapes = [...targetList.value];
    await guard(async () => {
        const instances = await rollDamage(current, parts, name);
        askSave(shapes, ability, dc, name, {
            ...(instances.length > 0 ? { damage: { instances, half } } : {}),
            ...(conditionOnFail() === undefined ? {} : { condition: conditionOnFail()! }),
        });
    });
}

async function castSpell(spell: SpellOption): Promise<void> {
    const current = actor.value;
    if (current?.kind !== "character") return;
    const stats = casting.value;
    if (stats === undefined) {
        error.value = "Ce personnage n'a pas de caractéristique d'incantation.";
        return;
    }
    const slot = spell.level === 0 ? 0 : (spellSlot[spell.id] ?? spell.level);
    const level = evaluate(current.character!).sheet.level;
    const parts = spellDamage(spell.id, slot, level);
    if ((spell.attack || parts.length > 0) && targetList.value.length === 0) {
        error.value = "Coche au moins une cible dans la liste.";
        return;
    }
    if (!spendSpellSlot(current.shape, slot)) return;
    if (spell.concentration) concentrate(current.shape, spell.name);
    if (spell.attack) {
        await useWeapon({ name: spell.name, bonus: stats.attack, damage: parts, kind: "spell" });
    } else if (parts.length > 0 || failCondition.value !== "") {
        await useSave(spell.name, spellAbility[spell.id] ?? "dex", stats.dc, parts, spellHalf[spell.id] ?? true);
    }
}

// Saves asked by hand (traps, environment)
const manual = reactive({ ability: "dex" as Ability, dc: 13, label: "Sauvegarde", dice: "", type: "fire", half: true });

function askManualSave(): void {
    if (targetList.value.length === 0) {
        error.value = "Coche au moins une cible dans la liste.";
        return;
    }
    const shapes = [...targetList.value];
    void guard(async () => {
        let damage;
        if (manual.dice.trim() !== "") {
            const outcome = await game.dice.roll(manual.dice.trim().replace(/([+-])/g, " $1 "), {
                label: `${manual.label}, dégâts`,
                shareWith: "dm",
            });
            damage = { instances: [{ amount: outcome.total, type: manual.type }], half: manual.half };
        }
        askSave(shapes, manual.ability, manual.dc, manual.label, {
            ...(damage === undefined ? {} : { damage }),
            ...(conditionOnFail() === undefined ? {} : { condition: conditionOnFail()! }),
        });
    });
}

// Requests waiting for players
const waitingRequests = computed(() =>
    combatLog.value.requests.flatMap((request) =>
        waitingTargets(request).map((target) => ({ request, target: target as GlobalId })),
    ),
);

function close(): void {
    panelOpen.value = false;
}

function describeDamage(parts: DamagePart[]): string {
    return parts
        .map(
            (part) => `${part.dice} ${damageType(part.type)}${part.condition === undefined ? "" : " (sous condition)"}`,
        )
        .join(" + ");
}

function signed(value: number): string {
    return value >= 0 ? `+${value}` : `−${-value}`;
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-combat-modal" @close="close">
        <template #header="{ dragStart, dragEnd }">
            <div class="combat-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <h2>Combat <small v-if="initiative.isActive">· round {{ initiative.roundCounter }}</small></h2>
                <button type="button" class="combat-close" title="Fermer" @click="close">✕</button>
            </div>
        </template>
        <div id="senechal-combat" class="combat">
            <p v-if="error" class="error" data-testid="combat-error">{{ error }}</p>
            <div class="row">
                <button type="button" data-action="roll-initiative" @click="guard(rollInitiative)">
                    Lancer l'initiative
                </button>
                <button type="button" data-action="toggle-initiative" @click="game.systems.initiative.toggleActive()">
                    {{ initiative.isActive ? "Arrêter le combat" : "Commencer le combat" }}
                </button>
                <button
                    type="button"
                    data-action="next-turn"
                    :disabled="!initiative.isActive"
                    @click="game.systems.initiative.nextTurn()"
                >
                    Tour suivant
                </button>
            </div>
            <p v-if="combatants.length === 0" class="muted">
                Ajoute des tokens à l'initiative (clic droit sur un token → Ajouter à l'initiative).
            </p>

            <table class="combatants">
                <thead>
                    <tr>
                        <th title="Cible">🎯</th>
                        <th>Init.</th>
                        <th>Nom</th>
                        <th>CA</th>
                        <th>PV</th>
                        <th>États</th>
                    </tr>
                </thead>
                <tbody>
                    <tr
                        v-for="entry of combatants"
                        :key="entry.shape"
                        :class="{ active: entry.active, down: entry.hp?.current === 0 }"
                        :data-combatant="entry.name"
                    >
                        <td>
                            <input
                                type="checkbox"
                                :checked="targets.has(entry.shape)"
                                :disabled="entry.kind === 'unknown'"
                                data-field="target"
                                @change="toggleTarget(entry.shape)"
                            />
                        </td>
                        <td>{{ entry.initiative ?? "—" }}</td>
                        <td>
                            <button type="button" class="link" @click="chosenActor = entry.shape">
                                {{ entry.active ? "▶ " : "" }}{{ entry.name }}
                            </button>
                            <small v-if="entry.kind === 'unknown'">
                                <button
                                    type="button"
                                    data-action="link"
                                    @click="guard(() => linkCreature(entry.shape))"
                                >
                                    Lier à une créature…
                                </button>
                            </small>
                            <small v-if="entry.deathSaves && entry.hp?.current === 0" class="muted" data-field="death">
                                ✔{{ entry.deathSaves.successes }} ✖{{ entry.deathSaves.failures }}
                            </small>
                        </td>
                        <td data-field="ac">{{ entry.ac ?? "—" }}</td>
                        <td>
                            <template v-if="entry.hp">
                                <span data-field="hp">{{ entry.hp.current }}</span>/{{ entry.hp.max
                                }}<span v-if="entry.hp.temp > 0"> (+{{ entry.hp.temp }})</span>
                                <div class="hp-edit">
                                    <input
                                        v-model.number="amounts[entry.shape]"
                                        type="number"
                                        min="0"
                                        data-field="amount"
                                    />
                                    <select v-model="damageTypes[entry.shape]" title="Type de dégâts">
                                        <option :value="undefined">sans type</option>
                                        <option v-for="type of DAMAGE_TYPES" :key="type" :value="type">
                                            {{ damageType(type) }}
                                        </option>
                                    </select>
                                    <button
                                        type="button"
                                        title="Dégâts"
                                        data-action="damage"
                                        @click="hurt(entry.shape)"
                                    >
                                        −
                                    </button>
                                    <button
                                        type="button"
                                        title="Soins"
                                        data-action="heal"
                                        @click="healing(entry.shape)"
                                    >
                                        +
                                    </button>
                                    <button type="button" title="PV temporaires" @click="healing(entry.shape, true)">
                                        T
                                    </button>
                                </div>
                            </template>
                        </td>
                        <td>
                            <span
                                v-for="condition of entry.conditions"
                                :key="condition"
                                class="chip"
                                :data-condition="condition"
                                title="Retirer"
                                @click="toggleCondition(entry.shape, condition, false)"
                                >{{ conditionName(condition)
                                }}<template v-if="entry.conditionRounds[condition]">
                                    ({{ entry.conditionRounds[condition] }})</template
                                ></span
                            >
                            <span
                                v-if="entry.concentration"
                                class="chip concentration"
                                data-field="concentration"
                                title="Mettre fin à la concentration"
                                @click="endConcentration(entry.shape)"
                                >◎ {{ entry.concentration }}</span
                            >
                            <div v-if="entry.kind !== 'unknown'" class="hp-edit">
                                <select v-model="newCondition[entry.shape]" data-field="condition">
                                    <option value="">+ état</option>
                                    <option
                                        v-for="condition of conditionList"
                                        :key="condition.id"
                                        :value="condition.id"
                                    >
                                        {{ condition.name }}
                                    </option>
                                </select>
                                <input
                                    v-model.number="newRounds[entry.shape]"
                                    type="number"
                                    min="1"
                                    placeholder="rounds"
                                    title="Durée en rounds (vide : sans durée)"
                                />
                                <button type="button" data-action="add-condition" @click="addCondition(entry.shape)">
                                    OK
                                </button>
                            </div>
                        </td>
                    </tr>
                </tbody>
            </table>

            <section v-if="actor && actor.kind !== 'unknown'" class="actor" data-section="actor">
                <h3>Actions de {{ actor.name }}</h3>
                <div class="row">
                    <label>
                        Jet
                        <select v-model="situational">
                            <option value="normal">normal</option>
                            <option value="advantage">avec avantage</option>
                            <option value="disadvantage">avec désavantage</option>
                        </select>
                    </label>
                    <label>
                        État si la sauvegarde échoue
                        <select v-model="failCondition">
                            <option value="">aucun</option>
                            <option v-for="condition of conditionList" :key="condition.id" :value="condition.id">
                                {{ condition.name }}
                            </option>
                        </select>
                    </label>
                    <input v-model.number="failRounds" type="number" min="1" placeholder="rounds" />
                </div>
                <div class="row">
                    <button
                        v-for="option of weaponOptions"
                        :key="option.name"
                        type="button"
                        class="roll"
                        :data-attack="option.name"
                        @click="useWeapon(option)"
                    >
                        {{ option.name }} {{ signed(option.bonus) }}
                        <small>{{ describeDamage(option.damage) }}</small>
                    </button>
                </div>
                <div v-if="saveActions.length > 0" class="row">
                    <button
                        v-for="action of saveActions"
                        :key="action.id"
                        type="button"
                        class="roll"
                        :data-save-action="action.name"
                        @click="
                            useSave(
                                action.name,
                                action.save!.ability,
                                action.save!.dc,
                                action.damage,
                                action.save!.half,
                            )
                        "
                    >
                        {{ action.name }} : {{ abilityName(action.save!.ability) }} DD {{ action.save!.dc }}
                        <small v-if="action.damage.length > 0">{{ describeDamage(action.damage) }}</small>
                    </button>
                </div>
                <table v-if="spells.length > 0" class="spells">
                    <tr v-for="spell of spells" :key="spell.id" :data-spell="spell.id">
                        <td>{{ spell.name }}</td>
                        <td>
                            <select
                                v-if="spell.level > 0"
                                v-model.number="spellSlot[spell.id]"
                                title="Niveau d'emplacement"
                            >
                                <option :value="undefined">niv. {{ spell.level }}</option>
                                <option v-for="slot of 9 - spell.level" :key="slot" :value="spell.level + slot">
                                    niv. {{ spell.level + slot }}
                                </option>
                            </select>
                            <span v-else class="muted">mineur</span>
                        </td>
                        <td>
                            <template v-if="!spell.attack">
                                <select v-model="spellAbility[spell.id]" title="Sauvegarde">
                                    <option :value="undefined">Dextérité</option>
                                    <option v-for="ability of SAVE_ABILITIES" :key="ability" :value="ability">
                                        {{ abilityName(ability) }}
                                    </option>
                                </select>
                                <label title="Moitié des dégâts si la sauvegarde réussit">
                                    <input
                                        type="checkbox"
                                        :checked="spellHalf[spell.id] ?? true"
                                        @change="spellHalf[spell.id] = !(spellHalf[spell.id] ?? true)"
                                    />
                                    ½
                                </label>
                            </template>
                            <span v-else class="muted">attaque {{ signed(casting?.attack ?? 0) }}</span>
                        </td>
                        <td>
                            <button type="button" class="roll" :data-cast="spell.id" @click="castSpell(spell)">
                                Lancer{{ spell.concentration ? " ◎" : "" }}
                            </button>
                        </td>
                    </tr>
                </table>
            </section>

            <details class="manual">
                <summary>Demander une sauvegarde aux cibles</summary>
                <div class="row">
                    <input v-model="manual.label" placeholder="Libellé" />
                    <select v-model="manual.ability" data-field="manual-ability">
                        <option v-for="ability of SAVE_ABILITIES" :key="ability" :value="ability">
                            {{ abilityName(ability) }}
                        </option>
                    </select>
                    DD <input v-model.number="manual.dc" type="number" min="1" data-field="manual-dc" />
                    <input v-model="manual.dice" placeholder="dégâts (ex. 4d6)" data-field="manual-dice" />
                    <select v-model="manual.type">
                        <option v-for="type of DAMAGE_TYPES" :key="type" :value="type">{{ damageType(type) }}</option>
                    </select>
                    <label><input v-model="manual.half" type="checkbox" /> ½ si réussite</label>
                    <button type="button" data-action="ask-save" @click="askManualSave">Demander</button>
                </div>
            </details>

            <section v-if="attackLines.length > 0" data-section="attacks">
                <h3>Attaques</h3>
                <div v-for="line of attackLines" :key="line.id" class="line" :data-hit="line.hit">
                    <span>{{ line.text }}</span>
                    <button
                        v-if="line.damage.length > 0"
                        type="button"
                        :disabled="line.applied"
                        data-action="apply-damage"
                        @click="applyLine(line)"
                    >
                        {{ line.applied ? "Appliqué" : "Appliquer les dégâts" }}
                    </button>
                </div>
            </section>

            <section v-if="waitingRequests.length > 0" data-section="waiting">
                <h3>En attente des joueurs</h3>
                <div v-for="entry of waitingRequests" :key="`${entry.request.id}:${entry.target}`" class="line">
                    <span>{{ entry.request.names[entry.target] }} : {{ entry.request.label }}</span>
                    <button type="button" @click="guard(() => rollInstead(entry.request, entry.target))">
                        Lancer à sa place
                    </button>
                </div>
            </section>

            <section v-if="notices.length > 0" data-section="log">
                <h3>Journal</h3>
                <div v-for="(notice, index) of notices" :key="index" class="notice">{{ notice }}</div>
            </section>
        </div>
    </component>
</template>

<style>
.senechal-combat-modal {
    width: min(900px, 96vw);
    max-height: 92vh;
    display: flex;
    flex-direction: column;
}

.senechal-combat-modal .combat-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.4rem 0.8rem;
    cursor: move;
    background: #f3e9e9;
}

.senechal-combat-modal .combat-header h2 {
    margin: 0;
    font-size: 1.2rem;
}

.senechal-combat-modal .combat-close {
    border: none;
    background: none;
    font-size: 1.2rem;
    cursor: pointer;
}

.senechal-combat-modal .combat {
    padding: 0.5rem 0.8rem;
    overflow: auto;
}

.senechal-combat-modal table {
    width: 100%;
    border-collapse: collapse;
}

.senechal-combat-modal td,
.senechal-combat-modal th {
    text-align: left;
    padding: 0.2rem 0.3rem;
    border-bottom: 1px solid #eee;
    vertical-align: top;
}

.senechal-combat-modal tr.active {
    background: #fff6d8;
}

.senechal-combat-modal tr.down {
    color: #a33;
}

.senechal-combat-modal .row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
    margin: 0.4rem 0;
}

.senechal-combat-modal .hp-edit {
    display: flex;
    gap: 0.2rem;
    margin-top: 0.2rem;
}

.senechal-combat-modal .hp-edit input {
    width: 4rem;
}

.senechal-combat-modal .chip {
    display: inline-block;
    padding: 0 0.4rem;
    margin: 0 0.2rem 0.2rem 0;
    border-radius: 0.6rem;
    background: #e8e0f4;
    cursor: pointer;
}

.senechal-combat-modal .chip.concentration {
    background: #dcecf8;
}

.senechal-combat-modal .roll {
    border: 1px solid #82c8a0;
    background: #eef8f2;
    border-radius: 0.3rem;
    cursor: pointer;
    padding: 0.2rem 0.5rem;
}

.senechal-combat-modal .link {
    border: none;
    background: none;
    cursor: pointer;
    padding: 0;
    font: inherit;
}

.senechal-combat-modal .line {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.2rem 0;
    border-bottom: 1px solid #f0f0f0;
}

.senechal-combat-modal .notice {
    font-size: 0.9em;
    color: #444;
}

.senechal-combat-modal .muted {
    color: #888;
}

.senechal-combat-modal .error {
    color: #b00020;
}

.senechal-combat-modal h3 {
    margin: 0.8rem 0 0.3rem;
}
</style>
