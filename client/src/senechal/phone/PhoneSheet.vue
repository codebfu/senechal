<script setup lang="ts">
// Sénéchal (lot 3) : fiche de personnage sur la page téléphone, en vue compacte ou complète (au choix du joueur).
// Même données et même calcul que la fiche du mod senechal.sheet (paquets @senechal/character et rules-5e).
import { type Character, type CombatRequest, answerFor, evaluate, resultOf } from "@senechal/character";
import {
    ABILITIES,
    type Condition,
    CONDITIONS,
    type D20Test,
    SKILLS,
    type Skill,
    applyDamage,
    criticalDice,
    heal,
} from "@senechal/rules-5e";
import { srd } from "@senechal/srd-data";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useToast } from "vue-toastification";

import type { DiceRollRequest } from "../../apiTypes";

import { answerCombat, loadSheet, phoneCombat, phoneContent, phoneSheet, rollLabelled, saveSheet } from "./connection";

const props = defineProps<{ token: string; shareWith: DiceRollRequest["shareWith"] }>();
const emit = defineEmits<{ rolled: [id: number] }>();

const { t } = useI18n();
const toast = useToast();
const terms = srd.terms;

const VIEW_KEY = "senechal.phone.sheetView";
const view = ref<"compact" | "full">(localStorage.getItem(VIEW_KEY) === "full" ? "full" : "compact");
watch(view, (value) => localStorage.setItem(VIEW_KEY, value));

watch(
    () => props.token,
    (token) => {
        loadSheet(token).catch((error: unknown) => toast.error(String(error)));
    },
    { immediate: true },
);

const character = computed<Character | null>(() => {
    if (phoneSheet.raw === null) return null;
    try {
        const parsed = JSON.parse(phoneSheet.raw) as Character;
        return parsed.build.classes.length > 0 ? parsed : null;
    } catch {
        return null;
    }
});
const evaluated = computed(() => {
    void phoneContent.version;
    return character.value === null ? null : evaluate(character.value);
});
const sheet = computed(() => evaluated.value!.sheet);
const play = computed(() => character.value!.play);
const amount = ref<number | null>(null);

function change(edit: (draft: Character) => void): void {
    const draft = JSON.parse(phoneSheet.raw!) as Character;
    edit(draft);
    saveSheet(JSON.stringify(draft));
}

function signed(value: number): string {
    return value >= 0 ? `+${value}` : `−${-value}`;
}

async function roll(expression: string, label: string): Promise<void> {
    try {
        const result = await rollLabelled(expression, `${character.value!.build.name} : ${label}`, props.shareWith);
        navigator.vibrate?.(50);
        emit("rolled", result.id);
    } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
    }
}

function rollTest(test: D20Test, label: string): void {
    if (test.autoFail) {
        toast.warning(t("senechal.phone.sheet.auto_fail", { label }));
        return;
    }
    const dice = test.mode === "advantage" ? "2d20kh1" : test.mode === "disadvantage" ? "2d20kl1" : "1d20";
    const bonus = test.bonus === 0 ? "" : test.bonus > 0 ? `+${test.bonus}` : `-${-test.bonus}`;
    const mode = test.mode === "normal" ? "" : ` (${t(`senechal.phone.${test.mode}`).toLowerCase()})`;
    void roll(`${dice}${bonus}`, `${label}${mode}`);
}

function damage(): void {
    const value = amount.value;
    if (!value || value < 0) return;
    change((draft) => {
        const result = applyDamage(draft.play.hp, [{ amount: value, type: "untyped" }]);
        draft.play.hp = result.hp;
        if (result.instantDeath) draft.play.deathSaves = { successes: 0, failures: 3 };
        if (result.concentrationDc !== null && draft.play.activeEffects.some((effect) => effect.concentration)) {
            toast.warning(t("senechal.phone.sheet.concentration", { dc: result.concentrationDc }));
        }
    });
    amount.value = null;
}

function healing(): void {
    const value = amount.value;
    if (!value || value < 0) return;
    change((draft) => {
        if (draft.play.hp.current === 0) draft.play.deathSaves = { successes: 0, failures: 0 };
        draft.play.hp = heal(draft.play.hp, value);
    });
    amount.value = null;
}

function toggleSlot(level: number, slot: number): void {
    change((draft) => {
        const used = draft.play.slotsUsed[level - 1] ?? 0;
        draft.play.slotsUsed[level - 1] = slot < used ? slot : slot + 1;
    });
}

function togglePact(slot: number): void {
    change((draft) => {
        draft.play.pactUsed = slot < draft.play.pactUsed ? slot : slot + 1;
    });
}

function toggleCondition(id: Condition): void {
    change((draft) => {
        const has = draft.play.conditions.includes(id);
        draft.play.conditions = has
            ? draft.play.conditions.filter((entry) => entry !== id)
            : [...draft.play.conditions, id];
    });
}

// Rolls the DM asked this token for (lot 4): saves, concentration, death saves, attack and damage rolls.
const pendingRequests = computed(() =>
    (phoneCombat.log?.requests ?? []).filter(
        (request) => request.targets.includes(props.token) && request.results[props.token] === undefined,
    ),
);
const answering = ref(new Set<string>());

async function answerRequest(request: CombatRequest): Promise<void> {
    if (answering.value.has(request.id)) return;
    answering.value.add(request.id);
    const name = character.value!.build.name;
    try {
        const plan = answerFor(request, sheet.value.saves);
        if (plan.expression === null) {
            answerCombat(request.id, props.token, {
                total: 0,
                natural: null,
                success: plan.success === true,
                automatic: true,
                by: name,
            });
            const key = plan.success === true ? "request_auto_success" : "request_auto_failure";
            toast.info(t(`senechal.phone.sheet.${key}`, { label: plan.label }));
            return;
        }
        const label = request.kind === "roll" ? plan.label : `${name} : ${plan.label}`;
        const result = await rollLabelled(plan.expression, label, props.shareWith);
        navigator.vibrate?.(50);
        emit("rolled", result.id);
        answerCombat(request.id, props.token, resultOf(request, Number(result.total), result.natural, name));
    } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
    } finally {
        answering.value.delete(request.id);
    }
}

function describe(request: CombatRequest): string {
    const dc = request.dc ?? 10;
    if (request.kind === "death") return t("senechal.phone.sheet.request_death");
    if (request.kind === "concentration") return t("senechal.phone.sheet.request_concentration", { dc });
    if (request.kind === "save") return t("senechal.phone.sheet.request_save", { label: request.label, dc });
    return request.label;
}

watch(
    () => pendingRequests.value.length,
    (count, before) => {
        if (count > (before ?? 0)) navigator.vibrate?.([100, 50, 100]);
    },
);

const abilities = ABILITIES.map((id) => ({ id, name: terms.abilities[id], short: terms.abilityAbbreviations[id] }));
const skills = (Object.keys(SKILLS) as Skill[])
    .map((id) => ({ id, name: terms.skills[id] ?? id }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
// Full view: each ability with its saving throw and skills, as on the printed sheet
const abilityBlocks = abilities.map((ability) => ({
    ...ability,
    skills: skills.filter((skill) => SKILLS[skill.id] === ability.id),
}));
const conditions = CONDITIONS.filter((id) => id !== "exhaustion").map((id) => ({
    id,
    name: terms.conditions[id] ?? id,
}));
const ordinal = (level: number): string => t("senechal.phone.sheet.slot_level", { level });
</script>

<template>
    <section v-if="token !== ''" id="senechal-phone-sheet" class="card">
        <p v-if="!phoneSheet.loaded" class="small">…</p>
        <p v-else-if="character === null" class="small">{{ t("senechal.phone.sheet.none") }}</p>
        <template v-else-if="evaluated">
            <h3 data-testid="phone-character">{{ character.build.name }}</h3>
            <div v-if="pendingRequests.length > 0" class="requests" data-testid="phone-requests">
                <strong>{{ t("senechal.phone.sheet.requests") }}</strong>
                <div v-for="request of pendingRequests" :key="request.id" class="row" :data-request="request.kind">
                    <span>{{ describe(request) }}</span>
                    <button class="primary" :disabled="answering.has(request.id)" @click="answerRequest(request)">
                        {{ t("senechal.phone.sheet.request_roll") }}
                    </button>
                </div>
            </div>
            <div class="row view-switch">
                <button :class="{ primary: view === 'compact' }" data-view="compact" @click="view = 'compact'">
                    {{ t("senechal.phone.sheet.compact") }}
                </button>
                <button :class="{ primary: view === 'full' }" data-view="full" @click="view = 'full'">
                    {{ t("senechal.phone.sheet.full") }}
                </button>
            </div>

            <div class="stats">
                <div><small>{{ t("senechal.phone.sheet.ac") }}</small><b data-testid="phone-ac">{{ sheet.ac }}</b></div>
                <div>
                    <small>{{ t("senechal.phone.sheet.hp") }}</small>
                    <b data-testid="phone-hp">{{ play.hp.current }}</b>/{{ sheet.hpMax }}
                    <span v-if="play.hp.temp">+{{ play.hp.temp }}</span>
                </div>
                <div>
                    <small>{{ t("senechal.phone.sheet.initiative") }}</small>
                    <button @click="rollTest(sheet.initiative, t('senechal.phone.sheet.initiative'))">
                        {{ signed(sheet.initiative.bonus) }}
                    </button>
                </div>
            </div>
            <div class="row">
                <input
                    v-model.number="amount"
                    type="number"
                    min="0"
                    inputmode="numeric"
                    data-testid="phone-hp-amount"
                />
                <button data-testid="phone-damage" @click="damage">{{ t("senechal.phone.sheet.damage") }}</button>
                <button @click="healing">{{ t("senechal.phone.sheet.heal") }}</button>
            </div>

            <!-- Compact view: what is used at the table. Full view: the order of the printed sheet (CSS order). -->
            <div class="sheet-flow" :class="view">
                <div class="block-attacks">
                    <h4>{{ t("senechal.phone.sheet.attacks") }}</h4>
                    <div v-for="attack of evaluated.attacks" :key="attack.itemId" class="row attack">
                        <span class="name">{{ attack.name }}</span>
                        <button
                            @click="
                                rollTest(
                                    { bonus: attack.attackBonus, mode: 'normal', autoFail: false, autoSucceed: false },
                                    attack.name,
                                )
                            "
                        >
                            {{ signed(attack.attackBonus) }}
                        </button>
                        <button
                            @click="
                                roll(
                                    attack.damage,
                                    `${attack.name} (${terms.damageTypes[attack.damageType] ?? attack.damageType})`,
                                )
                            "
                        >
                            {{ attack.damage }}
                        </button>
                        <button
                            @click="
                                roll(
                                    criticalDice(attack.damage),
                                    `${attack.name}, ${t('senechal.phone.sheet.critical')}`,
                                )
                            "
                        >
                            {{ t("senechal.phone.sheet.critical") }}
                        </button>
                    </div>
                </div>
                <div class="block-slots">
                    <template v-if="sheet.spellSlots.some((count) => count > 0) || sheet.pact.count > 0">
                        <h4>{{ t("senechal.phone.sheet.slots") }}</h4>
                        <div class="slots">
                            <template v-for="(count, index) of sheet.spellSlots" :key="index">
                                <span v-if="count > 0" :data-phone-slot="index + 1">
                                    {{ ordinal(index + 1) }}
                                    <input
                                        v-for="slot of count"
                                        :key="slot"
                                        type="checkbox"
                                        :checked="slot - 1 < (play.slotsUsed[index] ?? 0)"
                                        @change="toggleSlot(index + 1, slot - 1)"
                                    />
                                </span>
                            </template>
                            <span v-if="sheet.pact.count > 0">
                                {{ t("senechal.phone.sheet.pact") }}
                                <input
                                    v-for="slot of sheet.pact.count"
                                    :key="slot"
                                    type="checkbox"
                                    :checked="slot - 1 < play.pactUsed"
                                    @change="togglePact(slot - 1)"
                                />
                            </span>
                        </div>
                    </template>
                </div>
                <template v-if="view === 'compact'">
                    <h4>{{ t("senechal.phone.sheet.saves") }}</h4>
                    <div class="buttons">
                        <button
                            v-for="ability of abilities"
                            :key="ability.id"
                            @click="
                                rollTest(
                                    sheet.saves[ability.id],
                                    t('senechal.phone.sheet.save_of', { ability: ability.name }),
                                )
                            "
                        >
                            {{ ability.short }} {{ signed(sheet.saves[ability.id].bonus) }}
                        </button>
                    </div>

                    <h4>{{ t("senechal.phone.sheet.skills") }}</h4>
                    <div class="buttons">
                        <button
                            v-for="skill of skills"
                            :key="skill.id"
                            :data-phone-skill="skill.id"
                            :class="{ proficient: sheet.skills[skill.id].proficiency > 0 }"
                            @click="rollTest(sheet.skills[skill.id], skill.name)"
                        >
                            {{ skill.name }} {{ signed(sheet.skills[skill.id].bonus) }}
                        </button>
                    </div>
                </template>
                <template v-else>
                    <div class="block-abilities">
                        <div
                            v-for="ability of abilityBlocks"
                            :key="ability.id"
                            class="ability"
                            :data-phone-ability="ability.id"
                        >
                            <h4>{{ ability.name }}</h4>
                            <div class="buttons">
                                <button @click="rollTest(sheet.checks[ability.id], ability.name)">
                                    {{ sheet.abilities[ability.id].score }} ({{
                                        signed(sheet.abilities[ability.id].modifier)
                                    }})
                                </button>
                                <button
                                    :class="{ proficient: sheet.saves[ability.id].proficient }"
                                    @click="
                                        rollTest(
                                            sheet.saves[ability.id],
                                            t('senechal.phone.sheet.save_of', { ability: ability.name }),
                                        )
                                    "
                                >
                                    {{ t("senechal.phone.sheet.save_short") }}
                                    {{ signed(sheet.saves[ability.id].bonus) }}
                                </button>
                                <button
                                    v-for="skill of ability.skills"
                                    :key="skill.id"
                                    :data-phone-skill="skill.id"
                                    :class="{ proficient: sheet.skills[skill.id].proficiency > 0 }"
                                    @click="rollTest(sheet.skills[skill.id], skill.name)"
                                >
                                    {{ skill.name }} {{ signed(sheet.skills[skill.id].bonus) }}
                                </button>
                            </div>
                        </div>
                    </div>
                    <div class="block-passive">
                        <p class="small">
                            {{ t("senechal.phone.sheet.passive", { value: sheet.passive.perception }) }} ·
                            {{ t("senechal.phone.sheet.speed", { value: String(sheet.speed).replace(".", ",") }) }} ·
                            {{ t("senechal.phone.sheet.proficiency", { value: signed(sheet.proficiency) }) }}
                        </p>
                    </div>
                    <div class="block-spells">
                        <h4>{{ t("senechal.phone.sheet.spells") }}</h4>
                        <ul class="list">
                            <li
                                v-for="spell of character.build.spells"
                                :key="spell.name"
                                :class="{ off: spell.disabled }"
                            >
                                {{ spell.name }}
                                <small
                                    >({{
                                        spell.level === 0 ? t("senechal.phone.sheet.cantrip") : ordinal(spell.level)
                                    }})</small
                                >
                            </li>
                        </ul>
                    </div>
                    <div class="block-inventory">
                        <h4>{{ t("senechal.phone.sheet.inventory") }}</h4>
                        <ul class="list" data-testid="phone-inventory">
                            <li v-for="item of character.build.inventory" :key="item.id">
                                {{ item.name }}<template v-if="item.quantity > 1"> ×{{ item.quantity }}</template>
                                <small v-if="item.equipped"> · {{ t("senechal.phone.sheet.equipped") }}</small>
                            </li>
                        </ul>
                        <p class="small">
                            {{ character.build.currency.gp }} po · {{ character.build.currency.sp }} pa ·
                            {{ character.build.currency.cp }} pc
                        </p>
                    </div>
                    <div class="block-conditions">
                        <h4>{{ t("senechal.phone.sheet.conditions") }}</h4>
                        <div class="buttons">
                            <label v-for="condition of conditions" :key="condition.id">
                                <input
                                    type="checkbox"
                                    :checked="play.conditions.includes(condition.id)"
                                    @change="toggleCondition(condition.id)"
                                />
                                {{ condition.name }}
                            </label>
                        </div>
                    </div>
                </template>
            </div>
        </template>
    </section>
</template>

<style scoped lang="scss">
h3 {
    margin: 0 0 0.4rem;
}

.requests {
    border: 2px solid #e0a030;
    background: #fff6e0;
    border-radius: 0.4rem;
    padding: 0.4rem;
    margin-bottom: 0.5rem;
}

.view-switch button.primary {
    background: #82c8a0;
    font-weight: bold;
}

h4 {
    margin: 0.8rem 0 0.3rem;
}

.stats {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
    text-align: center;

    small {
        display: block;
    }

    b {
        font-size: 1.6rem;
    }
}

.row {
    display: flex;
    gap: 0.4rem;
    align-items: center;
    margin: 0.4rem 0;

    input {
        width: 5rem;
    }
}

.attack .name {
    flex: 1;
}

.buttons,
.slots {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
}

.buttons button.proficient {
    font-weight: bold;
}

.list {
    margin: 0;
    padding-left: 1.2rem;

    .off {
        text-decoration: line-through;
        opacity: 0.6;
    }
}

.small {
    font-size: 0.85rem;
    opacity: 0.8;
}

.sheet-flow {
    display: flex;
    flex-direction: column;
}

/* Order of the official character sheet: abilities and skills, weapons, then spells, equipment and conditions */
.sheet-flow.full {
    .block-abilities {
        order: 1;
    }

    .block-passive {
        order: 2;
    }

    .block-attacks {
        order: 3;
    }

    .block-slots {
        order: 4;
    }

    .block-spells {
        order: 5;
    }

    .block-inventory {
        order: 6;
    }

    .block-conditions {
        order: 7;
    }
}
</style>
