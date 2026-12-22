<script setup lang="ts">
import {
    type Condition,
    type D20Test,
    MAX_EXHAUSTION,
    applyDamage,
    criticalDice,
    d20Test,
    grantTemporary,
    heal,
    longRest,
    modifier,
    rollDeathSave,
    shortRest,
} from "@senechal/rules-5e";
import { computed, ref } from "vue";

import { abilityList, conditionList, damageType, meters, skillList, terms } from "../labels";
import { d20Expression, damageExpression, modeLabel, signed } from "../rolls";
import { character, evaluated, update, useApi } from "../state";
import ShapeChange from "./ShapeChange.vue";

const sheet = computed(() => evaluated.value!.sheet);
const play = computed(() => character.value!.play);
const amount = ref<number | null>(null);
const error = ref("");

async function roll(expression: string, label: string): Promise<number | null> {
    error.value = "";
    try {
        const outcome = await useApi().dice.roll(expression, { label: `${character.value!.build.name} : ${label}` });
        return outcome.total;
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
        return null;
    }
}

function rollTest(test: D20Test, label: string): void {
    if (test.autoFail) {
        error.value = `${label} : échec automatique (état)`;
        return;
    }
    void roll(d20Expression(test), `${label}${modeLabel(test.mode)}`);
}

const acTitle = computed(() =>
    evaluated.value!.breakdowns.ac.terms.map((term) => `${signed(term.value)} ${term.label}`).join("\n"),
);

function damage(): void {
    const value = amount.value;
    if (!value || value < 0) return;
    let concentration: number | null = null;
    update((draft) => {
        const result = applyDamage(draft.play.hp, [{ amount: value, type: "untyped" }], {});
        draft.play.hp = result.hp;
        concentration = result.concentrationDc;
        if (result.instantDeath) draft.play.deathSaves = { successes: 0, failures: 3 };
    });
    if (concentration !== null && character.value!.play.activeEffects.some((effect) => effect.concentration)) {
        error.value = `Concentration : jet de sauvegarde de Constitution DD ${concentration}`;
    }
    amount.value = null;
}

function healing(): void {
    const value = amount.value;
    if (!value || value < 0) return;
    update((draft) => {
        if (draft.play.hp.current === 0) draft.play.deathSaves = { successes: 0, failures: 0 };
        draft.play.hp = heal(draft.play.hp, value);
    });
    amount.value = null;
}

function temporary(): void {
    const value = amount.value;
    if (!value || value < 0) return;
    update((draft) => {
        draft.play.hp = grantTemporary(draft.play.hp, value);
    });
    amount.value = null;
}

async function deathSave(): Promise<void> {
    const total = await roll("1d20", "jet contre la mort");
    if (total === null) return;
    update((draft) => {
        const result = rollDeathSave(draft.play.deathSaves, total);
        draft.play.deathSaves = result.saves;
        if (result.state === "revived") draft.play.hp = { ...draft.play.hp, current: 1 };
    });
}

const hitDice = computed(() =>
    Object.entries(sheet.value.hitDice).map(([die, count]) => ({
        die: Number(die),
        count,
        used: play.value.hitDiceUsed[Number(die)] ?? 0,
    })),
);

async function spendHitDie(die: number): Promise<void> {
    const total = await roll(`1d${die}`, `dé de vie (repos court)`);
    if (total === null) return;
    const con = modifier(sheet.value.abilities.con.score);
    update((draft) => shortRestDraft(draft, die, total, con));
}

function shortRestDraft(draft: NonNullable<typeof character.value>, die: number, total: number, con: number) {
    const rested = shortRest(draft.play, [{ die, roll: total }], con, sheet.value.hitDice);
    draft.play = { ...draft.play, ...rested };
    return draft;
}

function finishShortRest(): void {
    update((draft) => {
        draft.play = { ...draft.play, ...shortRest(draft.play, [], 0, sheet.value.hitDice) };
    });
}

function finishLongRest(): void {
    update((draft) => {
        draft.play = { ...draft.play, ...longRest(draft.play) };
    });
}

function toggleCondition(id: Condition): void {
    update((draft) => {
        const has = draft.play.conditions.includes(id);
        draft.play.conditions = has
            ? draft.play.conditions.filter((entry) => entry !== id)
            : [...draft.play.conditions, id];
    });
}

function setExhaustion(value: number): void {
    update((draft) => {
        draft.play.exhaustion = value;
    });
}

function toggleInspiration(): void {
    update((draft) => {
        draft.play.heroicInspiration = !draft.play.heroicInspiration;
    });
}

function attackRoll(name: string, bonus: number): void {
    const context = {
        abilities: Object.fromEntries(abilityList.map((a) => [a.id, sheet.value.abilities[a.id].score])) as never,
        proficiency: sheet.value.proficiency,
    };
    const test = d20Test(bonus, "d20.attack.weapon", sheet.value.modifiers, context);
    void roll(d20Expression(test), `attaque, ${name}${modeLabel(test.mode)}`);
}

function damageRoll(name: string, expression: string, type: string, critical = false): void {
    void roll(
        damageExpression(critical ? criticalDice(expression) : expression),
        `${critical ? "critique" : "dégâts"}, ${name} (${damageType(type)})`,
    );
}
</script>

<template>
    <div class="main-tab">
        <p v-if="error" class="error" data-testid="sheet-error">{{ error }}</p>
        <div class="grid">
            <div class="box" :title="acTitle" data-stat="ac">
                <h4>Classe d'armure</h4>
                <span class="big">{{ sheet.ac }}</span>&nbsp;
                <small class="muted"> {{ evaluated!.breakdowns.ac.terms.map((term) => term.label).join(" + ") }}</small>
            </div>
            <div class="box" data-stat="initiative">
                <h4>Initiative</h4>
                <button type="button" class="roll big" @click="rollTest(sheet.initiative, 'initiative')">
                    {{ signed(sheet.initiative.bonus) }}
                </button>
            </div>
            <div class="box" data-stat="speed">
                <h4>Vitesse</h4>
                <span class="big">{{ meters(sheet.speed) }}</span>
            </div>
            <div class="box">
                <h4>Maîtrise</h4>
                <span class="big">{{ signed(sheet.proficiency) }}</span>
            </div>
            <div class="box">
                <h4>Inspiration héroïque</h4>
                <label
                    ><input type="checkbox" :checked="play.heroicInspiration" @change="toggleInspiration" />
                    disponible</label
                >
            </div>
        </div>

        <div class="box hp-box" data-stat="hp">
            <h4>Points de vie</h4>
            <div class="row">
                <span class="big" data-testid="hp-current">{{ play.hp.current }}</span>
                <span>/ {{ sheet.hpMax }}</span>
                <span v-if="play.hp.temp" class="muted">(+{{ play.hp.temp }} temporaires)</span>
                <input
                    v-model.number="amount"
                    type="number"
                    min="0"
                    placeholder="Valeur"
                    style="width: 5rem"
                    data-testid="hp-amount"
                />
                <button type="button" @click="damage">Dégâts</button>
                <button type="button" @click="healing">Soins</button>
                <button type="button" @click="temporary">PV temporaires</button>
            </div>
            <div v-if="play.hp.current === 0" class="row">
                <strong>Jets contre la mort :</strong>
                <span>réussites {{ play.deathSaves.successes }}/3</span>
                <span>échecs {{ play.deathSaves.failures }}/3</span>
                <button
                    v-if="play.deathSaves.failures < 3 && play.deathSaves.successes < 3"
                    type="button"
                    class="roll"
                    @click="deathSave"
                >
                    Lancer
                </button>
                <strong v-if="play.deathSaves.failures >= 3" class="error">Mort</strong>
                <strong v-else-if="play.deathSaves.successes >= 3">Stabilisé</strong>
            </div>
            <div class="row">
                <span>Dés de vie :</span>
                <button
                    v-for="pool of hitDice"
                    :key="pool.die"
                    type="button"
                    class="roll"
                    :disabled="pool.used >= pool.count"
                    :title="`Dépenser un d${pool.die} (repos court)`"
                    @click="spendHitDie(pool.die)"
                >
                    d{{ pool.die }} : {{ pool.count - pool.used }}/{{ pool.count }}
                </button>
                <button type="button" @click="finishShortRest">Fin du repos court</button>
                <button type="button" @click="finishLongRest">Repos long</button>
            </div>
        </div>

        <h3>Caractéristiques</h3>
        <div class="grid">
            <div v-for="ability of abilityList" :key="ability.id" class="box" :data-ability="ability.id">
                <h4>{{ ability.name }}</h4>
                <span class="big">{{ sheet.abilities[ability.id].score }}</span>
                <span> ({{ signed(sheet.abilities[ability.id].modifier) }})</span>
                <div class="row">
                    <button
                        type="button"
                        class="roll"
                        @click="rollTest(sheet.checks[ability.id], `test de ${ability.name}`)"
                    >
                        Test
                    </button>
                    <button
                        type="button"
                        class="roll"
                        :class="{ proficient: sheet.saves[ability.id].proficient }"
                        @click="rollTest(sheet.saves[ability.id], `sauvegarde de ${ability.name}`)"
                    >
                        JS {{ signed(sheet.saves[ability.id].bonus)
                        }}{{ sheet.saves[ability.id].proficient ? " •" : "" }}
                    </button>
                </div>
            </div>
        </div>

        <h3>Attaques</h3>
        <table v-if="evaluated!.attacks.length > 0">
            <tbody>
                <tr v-for="attack of evaluated!.attacks" :key="attack.itemId" :data-attack="attack.name">
                    <td>{{ attack.name }}<small v-if="attack.range" class="muted"> {{ attack.range }}</small></td>
                    <td>
                        <button type="button" class="roll" @click="attackRoll(attack.name, attack.attackBonus)">
                            {{ signed(attack.attackBonus) }}
                        </button>
                    </td>
                    <td>
                        <button
                            type="button"
                            class="roll"
                            @click="damageRoll(attack.name, attack.damage, attack.damageType)"
                        >
                            {{ attack.damage }} {{ damageType(attack.damageType) }}
                        </button>
                        <button
                            type="button"
                            class="roll"
                            title="Coup critique : dés doublés"
                            @click="damageRoll(attack.name, attack.damage, attack.damageType, true)"
                        >
                            critique
                        </button>
                    </td>
                    <td class="muted">{{ attack.mastery ? `botte : ${terms.weaponMasteries[attack.mastery] ?? attack.mastery}` : "" }}</td>
                </tr>
            </tbody>
        </table>
        <p v-else class="muted">Aucune arme dans l'inventaire.</p>

        <h3>Compétences</h3>
        <table class="skills">
            <tbody>
                <tr v-for="skill of skillList" :key="skill.id" :data-skill="skill.id">
                    <td>
                        {{
                            sheet.skills[skill.id].proficiency === 2
                                ? "◆"
                                : sheet.skills[skill.id].proficiency === 1
                                  ? "●"
                                  : "○"
                        }}
                    </td>
                    <td>
                        {{ skill.name }}
                        <small class="muted">({{ abilityList.find((a) => a.id === skill.ability)!.short }})</small>
                    </td>
                    <td>
                        <button type="button" class="roll" @click="rollTest(sheet.skills[skill.id], skill.name)">
                            {{ signed(sheet.skills[skill.id].bonus) }}{{ modeLabel(sheet.skills[skill.id].mode) }}
                        </button>
                    </td>
                </tr>
            </tbody>
        </table>
        <p class="muted">
            Perception passive {{ sheet.passive.perception }} · Perspicacité passive {{ sheet.passive.insight }} ·
            Investigation passive
            {{ sheet.passive.investigation }}
        </p>

        <h3>États</h3>
        <div class="row">
            <label v-for="condition of conditionList" :key="condition.id">
                <input
                    type="checkbox"
                    :checked="play.conditions.includes(condition.id)"
                    :data-condition="condition.id"
                    @change="toggleCondition(condition.id)"
                />
                {{ condition.name }}
            </label>
        </div>
        <div class="row">
            <label>
                Épuisement
                <select
                    :value="play.exhaustion"
                    data-testid="exhaustion"
                    @change="setExhaustion(Number(($event.target as HTMLSelectElement).value))"
                >
                    <option v-for="level of MAX_EXHAUSTION + 1" :key="level" :value="level - 1">{{ level - 1 }}</option>
                </select>
            </label>
            <span v-if="play.exhaustion >= MAX_EXHAUSTION" class="error">Épuisement 6 : mort</span>
        </div>
        <ShapeChange />
    </div>
</template>
