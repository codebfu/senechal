<script setup lang="ts">
import {
    type Ability,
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

import { abilityList, className, damageType, meters, skillList, terms } from "../labels";
import { d20Expression, damageExpression, modeLabel, signed } from "../rolls";
import { character, evaluated, update } from "../state";

import { openRule, roll, rollError, rollTest } from "./actions";
import { classFeatures, feats, size, speciesTraits, training } from "./origin";
import { castingFor, spellDamage } from "./spells";

const sheet = computed(() => evaluated.value!.sheet);
const build = computed(() => character.value!.build);
const play = computed(() => character.value!.play);
const amount = ref<number | null>(null);

// Ability blocks laid out as on the printed sheet: two columns
const columns: Ability[][] = [
    ["str", "dex", "con"],
    ["int", "wis", "cha"],
];
const abilityName = (id: Ability) => abilityList.find((entry) => entry.id === id)!.name;
const skillsOf = (id: Ability) => skillList.filter((skill) => skill.ability === id);

const classes = computed(() => build.value.classes.map((entry) => className(entry.id)).join(" / "));
const subclasses = computed(() =>
    build.value.classes
        .map((entry) => entry.subclass?.name)
        .filter(Boolean)
        .join(" / "),
);
const acTitle = computed(() =>
    evaluated.value!.breakdowns.ac.terms.map((term) => `${signed(term.value)} ${term.label}`).join("\n"),
);
const hasShield = computed(() => evaluated.value!.breakdowns.ac.terms.some((term) => /bouclier/i.test(term.label)));

const hitDice = computed(() =>
    Object.entries(sheet.value.hitDice).map(([die, count]) => ({
        die: Number(die),
        count,
        used: play.value.hitDiceUsed[Number(die)] ?? 0,
    })),
);
const hitDiceUsed = computed(() => hitDice.value.reduce((sum, pool) => sum + pool.used, 0));
const hitDiceMax = computed(() => hitDice.value.map((pool) => `${pool.count}d${pool.die}`).join(" + "));

const features = computed(() => classFeatures(build.value));
const featureColumns = computed(() => {
    const half = Math.ceil(features.value.length / 2);
    return [features.value.slice(0, half), features.value.slice(half)];
});
const traits = computed(() => speciesTraits(build.value));
const featList = computed(() => feats(build.value));
const equipmentTraining = computed(() => training(build.value));
const armorTraining = [
    { id: "light", label: "Légère" },
    { id: "medium", label: "Interm." },
    { id: "heavy", label: "Lourde" },
    { id: "shield", label: "Bouclier" },
] as const;

// Offensive cantrips join the weapons, as on the printed sheet
const cantrips = computed(() =>
    build.value.spells
        .filter((spell) => spell.level === 0 && !spell.disabled)
        .map((spell) => ({
            spell,
            damage: spellDamage(spell, sheet.value.level),
            casting: castingFor(sheet.value, spell),
        }))
        .filter((entry) => entry.damage !== null),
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
        rollError.value = `Concentration : jet de sauvegarde de Constitution DD ${concentration}`;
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

async function spendHitDie(die: number): Promise<void> {
    const total = await roll(`1d${die}`, "dé de vie (repos court)");
    if (total === null) return;
    const con = modifier(sheet.value.abilities.con.score);
    update((draft) => {
        draft.play = { ...draft.play, ...shortRest(draft.play, [{ die, roll: total }], con, sheet.value.hitDice) };
    });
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

function toggleInspiration(): void {
    update((draft) => {
        draft.play.heroicInspiration = !draft.play.heroicInspiration;
    });
}

function setXp(value: number): void {
    update((draft) => {
        draft.build.xp = Math.max(0, Math.floor(value || 0));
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

function proficiencyTitle(level: number): string {
    return level >= 2 ? "Expertise" : level === 1 ? "Maîtrise" : "";
}
</script>

<template>
    <div class="paper-page page-core">
        <!-- Identity, level, armor class, hit points, hit dice and death saves -->
        <header class="paper-band">
            <div class="frame identity">
                <div class="field wide">
                    <strong class="value name">{{ build.name || "…" }}</strong>
                    <label>Nom du personnage</label>
                </div>
                <div class="field">
                    <span class="value">{{ build.background?.name ?? "" }}</span>
                    <label>Historique</label>
                </div>
                <div class="field">
                    <span class="value">{{ classes }}</span>
                    <label>Classe</label>
                </div>
                <div class="field">
                    <span class="value">{{ build.species?.name ?? "" }}</span>
                    <label>Espèce</label>
                </div>
                <div class="field">
                    <span class="value">{{ subclasses }}</span>
                    <label>Sous-classe</label>
                </div>
            </div>
            <div class="frame medallion level">
                <span class="value big">{{ sheet.level }}</span>
                <label>Niveau</label>
                <input
                    class="xp"
                    type="number"
                    min="0"
                    :value="build.xp"
                    title="Points d'expérience"
                    @change="setXp(Number(($event.target as HTMLInputElement).value))"
                />
                <label>PX</label>
            </div>
            <div class="frame shield-box" data-stat="ac" :title="acTitle">
                <label class="title">Classe d'armure</label>
                <span class="big">{{ sheet.ac }}</span>
                <label class="small-check"><span class="check" :class="{ on: hasShield }"></span> Bouclier</label>
            </div>
            <div class="frame hp" data-stat="hp">
                <label class="title">Points de vie</label>
                <div class="hp-values">
                    <div class="field">
                        <span class="value big" data-testid="hp-current">{{ play.hp.current }}</span>
                        <label>Actuels</label>
                    </div>
                    <div class="field">
                        <span class="value">{{ play.hp.temp || "" }}</span>
                        <label>Temp</label>
                    </div>
                    <div class="field">
                        <span class="value">{{ sheet.hpMax }}</span>
                        <label>Max</label>
                    </div>
                </div>
                <div class="hp-actions">
                    <input v-model.number="amount" type="number" min="0" placeholder="Valeur" data-testid="hp-amount" />
                    <button type="button" @click="damage">Dégâts</button>
                    <button type="button" @click="healing">Soins</button>
                    <button type="button" @click="temporary">PV temporaires</button>
                </div>
            </div>
            <div class="frame hit-dice">
                <label class="title">Dés de vie</label>
                <div class="hp-values">
                    <div class="field">
                        <span class="value">{{ hitDiceUsed }}</span>
                        <label>Dépensés</label>
                    </div>
                    <div class="field">
                        <span class="value">{{ hitDiceMax }}</span>
                        <label>Max</label>
                    </div>
                </div>
                <div class="hp-actions">
                    <button
                        v-for="pool of hitDice"
                        :key="pool.die"
                        type="button"
                        class="roll"
                        :disabled="pool.used >= pool.count"
                        :title="`Dépenser un d${pool.die} (repos court)`"
                        @click="spendHitDie(pool.die)"
                    >
                        d{{ pool.die }}
                    </button>
                    <button type="button" title="Fin du repos court" @click="finishShortRest">Repos court</button>
                    <button type="button" @click="finishLongRest">Repos long</button>
                </div>
            </div>
            <div class="frame death-saves">
                <label class="title">Jets contre la mort</label>
                <div>
                    <span
                        v-for="index of 3"
                        :key="index"
                        class="diamond"
                        :class="{ on: index <= play.deathSaves.successes }"
                    ></span>
                </div>
                <label>Réussites</label>
                <div>
                    <span
                        v-for="index of 3"
                        :key="index"
                        class="diamond"
                        :class="{ on: index <= play.deathSaves.failures }"
                    ></span>
                </div>
                <label>Échecs</label>
                <button
                    v-if="play.hp.current === 0 && play.deathSaves.failures < 3 && play.deathSaves.successes < 3"
                    type="button"
                    class="roll"
                    @click="deathSave"
                >
                    Lancer
                </button>
                <strong v-if="play.deathSaves.failures >= 3" class="error">Mort</strong>
                <strong v-else-if="play.deathSaves.successes >= 3">Stabilisé</strong>
            </div>
        </header>

        <p v-if="rollError" class="error" data-testid="sheet-error">{{ rollError }}</p>

        <div class="core-grid">
            <!-- Abilities with their saving throw and skills -->
            <div v-for="(column, index) of columns" :key="index" class="ability-column">
                <div v-if="index === 0" class="frame proficiency">
                    <label class="title">Bonus de maîtrise</label>
                    <span class="big">{{ signed(sheet.proficiency) }}</span>
                </div>
                <div v-for="ability of column" :key="ability" class="frame ability" :data-ability="ability">
                    <label class="title">{{ abilityName(ability) }}</label>
                    <div class="ability-scores">
                        <button
                            type="button"
                            class="modifier"
                            :title="`Test de ${abilityName(ability)}`"
                            @click="rollTest(sheet.checks[ability], `test de ${abilityName(ability)}`)"
                        >
                            {{ signed(sheet.abilities[ability].modifier) }}
                        </button>
                        <span class="score" title="Valeur">{{ sheet.abilities[ability].score }}</span>
                    </div>
                    <ul class="skill-list">
                        <li class="save" :data-save="ability">
                            <span
                                class="check"
                                :class="{ on: sheet.saves[ability].proficient }"
                                :title="sheet.saves[ability].proficient ? 'Maîtrise' : ''"
                            ></span>
                            <button
                                type="button"
                                class="roll"
                                @click="rollTest(sheet.saves[ability], `sauvegarde de ${abilityName(ability)}`)"
                            >
                                {{ signed(sheet.saves[ability].bonus) }}{{ modeLabel(sheet.saves[ability].mode) }}
                            </button>
                            <span>Jet de sauvegarde</span>
                        </li>
                        <li v-for="skill of skillsOf(ability)" :key="skill.id" :data-skill="skill.id">
                            <span
                                class="check"
                                :class="{
                                    on: sheet.skills[skill.id].proficiency >= 1,
                                    expert: sheet.skills[skill.id].proficiency >= 2,
                                }"
                                :title="proficiencyTitle(sheet.skills[skill.id].proficiency)"
                            ></span>
                            <button type="button" class="roll" @click="rollTest(sheet.skills[skill.id], skill.name)">
                                {{ signed(sheet.skills[skill.id].bonus) }}{{ modeLabel(sheet.skills[skill.id].mode) }}
                            </button>
                            <span>{{ skill.name }}</span>
                        </li>
                    </ul>
                </div>
                <div v-if="index === 0" class="frame inspiration">
                    <label class="title">Inspiration héroïque</label>
                    <button
                        type="button"
                        class="diamond big-diamond"
                        :class="{ on: play.heroicInspiration }"
                        :title="play.heroicInspiration ? 'Disponible' : 'Non disponible'"
                        data-testid="inspiration"
                        @click="toggleInspiration"
                    ></button>
                </div>
            </div>

            <div class="core-right">
                <div class="stat-row">
                    <div class="frame stat" data-stat="initiative">
                        <label class="title">Initiative</label>
                        <button type="button" class="roll big" @click="rollTest(sheet.initiative, 'initiative')">
                            {{ signed(sheet.initiative.bonus) }}
                        </button>
                    </div>
                    <div class="frame stat" data-stat="speed">
                        <label class="title">Vitesse</label>
                        <span class="big">{{ meters(sheet.speed) }}</span>
                    </div>
                    <div class="frame stat" data-stat="size">
                        <label class="title">Taille</label>
                        <span class="big">{{ size(build) }}</span>
                    </div>
                    <div
                        class="frame stat"
                        data-stat="passive-perception"
                        :title="`Perspicacité passive ${sheet.passive.insight} · Investigation passive ${sheet.passive.investigation}`"
                    >
                        <label class="title">Perception passive</label>
                        <span class="big">{{ sheet.passive.perception }}</span>
                    </div>
                </div>

                <section class="frame boxed weapons">
                    <h4>Armes et sorts mineurs offensifs</h4>
                    <table>
                        <thead>
                            <tr>
                                <th>Nom</th>
                                <th>Bonus Att</th>
                                <th>Dégâts &amp; Type</th>
                                <th>Notes</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="attack of evaluated!.attacks" :key="attack.itemId" :data-attack="attack.name">
                                <td>{{ attack.name }}</td>
                                <td>
                                    <button
                                        type="button"
                                        class="roll"
                                        @click="attackRoll(attack.name, attack.attackBonus)"
                                    >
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
                                        crit.
                                    </button>
                                </td>
                                <td class="muted">
                                    {{
                                        [
                                            attack.range,
                                            attack.mastery
                                                ? (terms.weaponMasteries[attack.mastery] ?? attack.mastery)
                                                : "",
                                        ]
                                            .filter(Boolean)
                                            .join(" · ")
                                    }}
                                </td>
                            </tr>
                            <tr
                                v-for="{ spell, damage: dice, casting } of cantrips"
                                :key="spell.name"
                                :data-cantrip="spell.name"
                            >
                                <td>
                                    <a
                                        v-if="spell.srd"
                                        href="#"
                                        @click.prevent="openRule($event, `spell.${spell.srd}`)"
                                        >{{ spell.name }}</a
                                    >
                                    <span v-else>{{ spell.name }}</span>
                                </td>
                                <td>
                                    <button
                                        v-if="casting"
                                        type="button"
                                        class="roll"
                                        :title="`DD des sorts ${casting.dc}`"
                                        @click="attackRoll(spell.name, casting.attack)"
                                    >
                                        {{ signed(casting.attack) }}
                                    </button>
                                </td>
                                <td>
                                    <button
                                        type="button"
                                        class="roll"
                                        @click="damageRoll(spell.name, dice!.dice, dice!.type)"
                                    >
                                        {{ dice!.dice }} {{ damageType(dice!.type) }}
                                    </button>
                                </td>
                                <td class="muted">
                                    sort mineur<template v-if="casting"> · DD {{ casting.dc }}</template>
                                </td>
                            </tr>
                            <tr v-if="evaluated!.attacks.length === 0 && cantrips.length === 0">
                                <td colspan="4" class="muted">Aucune arme dans l'inventaire.</td>
                            </tr>
                        </tbody>
                    </table>
                </section>

                <section class="frame boxed features">
                    <div v-for="(column, index) of featureColumns" :key="index" class="feature-column">
                        <h4>Capacités de classe</h4>
                        <ul>
                            <li v-for="feature of column" :key="feature.name">
                                <a v-if="feature.rule" href="#" @click.prevent="openRule($event, feature.rule)">{{
                                    feature.name
                                }}</a>
                                <strong v-else>{{ feature.name }}</strong>
                                <small v-if="feature.detail" class="muted"> ({{ feature.detail }})</small>
                            </li>
                        </ul>
                    </div>
                </section>

                <div class="two-boxes">
                    <section class="frame boxed">
                        <h4>Traits d'espèce</h4>
                        <ul>
                            <li v-for="trait of traits" :key="trait.name">
                                <a v-if="trait.rule" href="#" @click.prevent="openRule($event, trait.rule)">{{
                                    trait.name
                                }}</a>
                                <span v-else>{{ trait.name }}</span>
                            </li>
                        </ul>
                    </section>
                    <section class="frame boxed">
                        <h4>Dons</h4>
                        <ul>
                            <li v-for="feat of featList" :key="feat.name">
                                <a v-if="feat.rule" href="#" @click.prevent="openRule($event, feat.rule)">{{
                                    feat.name
                                }}</a>
                                <span v-else>{{ feat.name }}</span>
                            </li>
                        </ul>
                    </section>
                </div>
            </div>

            <section class="frame boxed training">
                <h4>Formations et maîtrises d'équipement</h4>
                <div class="armor-row">
                    <strong class="label">Armures</strong>
                    <span v-for="armor of armorTraining" :key="armor.id" class="small-check">
                        <span class="check" :class="{ on: equipmentTraining.armor.has(armor.id) }"></span>
                        {{ armor.label }}
                    </span>
                </div>
                <strong class="label">Armes</strong>
                <p>{{ equipmentTraining.weapons.join(", ") }}</p>
                <strong class="label">Outils</strong>
                <p>{{ build.tools.join(", ") }}</p>
            </section>
        </div>
    </div>
</template>
