<script setup lang="ts">
// Sheet of a companion or familiar for its owner: hit points, conditions and the stat block's actions.
import {
    type CreatureAction,
    damageCreature,
    damageFormula,
    evaluateCreature,
    setCondition,
} from "@senechal/character";
import { type D20Test, grantTemporary, heal } from "@senechal/rules-5e";
import { computed, ref } from "vue";

import { contentVersion } from "../contentVersion";
import { conditionList } from "../labels";
import { d20Expression, damageExpression, signed } from "../rolls";
import { useApi } from "../state";

import { closeCompanion, companionData, updateCompanion } from "./companion";

const game = useApi();
const Modal = game.components.Modal;
const amount = ref(0);
const error = ref("");

const creature = computed(() => companionData.value);
const evaluated = computed(() => {
    void contentVersion.value;
    return creature.value === null ? null : evaluateCreature(creature.value);
});

async function roll(expression: string, label: string): Promise<void> {
    error.value = "";
    try {
        await game.dice.roll(expression, { label: `${creature.value!.name} : ${label}` });
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    }
}

function rollTest(test: D20Test, label: string): void {
    void roll(d20Expression(test), label);
}

function rollAttack(action: CreatureAction): void {
    if (action.attackBonus !== null)
        void roll(d20Expression({ bonus: action.attackBonus, mode: "normal" }), `attaque, ${action.name}`);
}

function rollDamage(action: CreatureAction): void {
    if (action.damage.length > 0) void roll(damageExpression(damageFormula(action.damage)), `dégâts, ${action.name}`);
}

function hurt(): void {
    const value = Math.max(0, Math.floor(amount.value));
    if (value === 0 || evaluated.value === null) return;
    updateCompanion((draft) => damageCreature(draft, [{ amount: value, type: "bludgeoning" }], {}).creature);
}

function cure(): void {
    const value = Math.max(0, Math.floor(amount.value));
    if (value > 0) updateCompanion((draft) => ({ ...draft, hp: heal(draft.hp, value) }));
}

function temporary(): void {
    const value = Math.max(0, Math.floor(amount.value));
    if (value > 0) updateCompanion((draft) => ({ ...draft, hp: grantTemporary(draft.hp, value) }));
}

function toggle(id: (typeof conditionList)[number]["id"], on: boolean): void {
    updateCompanion((draft) => setCondition(draft, id, on));
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-tool-modal" @close="closeCompanion">
        <template #header="{ dragStart, dragEnd }">
            <div class="tool-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <h2>{{ creature?.name ?? "Compagnon" }}</h2>
                <button type="button" class="tool-close" title="Fermer" @click="closeCompanion">✕</button>
            </div>
        </template>
        <div v-if="creature && evaluated" id="senechal-companion" class="tool-body">
            <p v-if="error" class="error">{{ error }}</p>
            <div class="row">
                <span>CA {{ evaluated.ac }}</span>
                <span data-testid="companion-hp"
                    >PV {{ creature.hp.current }} / {{ creature.hp.max
                    }}<template v-if="creature.hp.temp"> (+{{ creature.hp.temp }})</template></span
                >
                <button type="button" @click="rollTest(evaluated.initiative, 'initiative')">
                    Initiative {{ signed(evaluated.initiative.bonus) }}
                </button>
            </div>
            <div class="row">
                <input v-model.number="amount" type="number" min="0" style="width: 5em" />
                <button type="button" @click="hurt">Dégâts</button>
                <button type="button" @click="cure">Soins</button>
                <button type="button" @click="temporary">PV temporaires</button>
            </div>
            <div class="row">
                <button
                    v-for="(test, ability) of evaluated.saves"
                    :key="ability"
                    type="button"
                    @click="rollTest(test, `sauvegarde ${ability.toUpperCase()}`)"
                >
                    JS {{ ability.toUpperCase() }} {{ signed(test.bonus) }}
                </button>
            </div>
            <h3>Actions</h3>
            <table>
                <tr v-for="action of evaluated.actions" :key="action.id">
                    <td :title="action.text">{{ action.name }}</td>
                    <td>
                        <button v-if="action.attackBonus !== null" type="button" @click="rollAttack(action)">
                            {{ signed(action.attackBonus) }}
                        </button>
                        <button v-if="action.damage.length > 0" type="button" @click="rollDamage(action)">
                            {{ damageFormula(action.damage) }}
                        </button>
                        <span v-if="action.save" class="muted">JS DD {{ action.save.dc }}</span>
                    </td>
                </tr>
            </table>
            <h3>États</h3>
            <div class="row">
                <label v-for="condition of conditionList" :key="condition.id">
                    <input
                        type="checkbox"
                        :checked="creature.conditions.includes(condition.id)"
                        @change="toggle(condition.id, ($event.target as HTMLInputElement).checked)"
                    />
                    {{ condition.name }}
                </label>
            </div>
        </div>
    </component>
</template>
