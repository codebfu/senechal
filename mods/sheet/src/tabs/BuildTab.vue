<script setup lang="ts">
import {
    POINT_BUY_BUDGET,
    STANDARD_ARRAY,
    type CharacterBuild,
    applyBackground,
    backgroundInfo,
    conHpBonus,
    isStandardArray,
    levelUp,
    multiclassProblems,
    nextLevelInfo,
    pointBuyCost,
    syncPlay,
    validBackgroundBonus,
} from "@senechal/character";
import { ABILITIES, type Abilities, type Ability, CLASSES, type Skill } from "@senechal/rules-5e";
import { srd } from "@senechal/srd-data";
import { computed, reactive, ref, watch } from "vue";

import { abilityList, className, skillList, terms } from "../labels";
import { character, update, useApi } from "../state";

import HomebrewRefs from "./HomebrewRefs.vue";

const build = computed(() => character.value!.build);
const creating = computed(() => build.value.classes.length === 0);
const error = ref("");

// --- Création ----------------------------------------------------------------------------------------------------

const form = reactive({
    name: build.value.name,
    classId: "fighter",
    speciesId: "human",
    lineageId: "",
    backgroundId: "soldier",
    bonusMode: "2-1" as "2-1" | "1-1-1",
    plusTwo: "" as Ability | "",
    plusOne: "" as Ability | "",
    method: "standard" as "standard" | "points" | "dice",
    scores: { str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8 } as Abilities,
    skills: [] as Skill[],
});

const lineages = computed(() => {
    const data = srd.species.find((species) => species.id === form.speciesId)?.data as
        | { subspecies?: { index: string; name: string }[] }
        | undefined;
    return data?.subspecies ?? [];
});
const background = computed(() => backgroundInfo(form.backgroundId));
const classData = computed(() => srd.classes.find((klass) => klass.id === form.classId));
const skillChoice = computed(() => {
    const choice = classData.value?.proficiencyChoices.find((entry) => entry.desc.includes("Choose"));
    const options = ((choice?.from as { options?: { item?: { index: string } }[] } | undefined)?.options ?? [])
        .map((option) => option.item?.index.replace(/^skill-/, "") as Skill)
        .filter((skill) => skillList.some((entry) => entry.id === skill));
    return { count: choice?.choose ?? 2, options: options.length > 0 ? options : skillList.map((entry) => entry.id) };
});
const bonus = computed<Partial<Abilities>>(() => {
    if (form.bonusMode === "1-1-1")
        return Object.fromEntries((background.value?.abilities ?? []).map((ability) => [ability, 1]));
    const result: Partial<Abilities> = {};
    if (form.plusTwo) result[form.plusTwo] = 2;
    if (form.plusOne && form.plusOne !== form.plusTwo) result[form.plusOne] = 1;
    return result;
});
const scoreProblem = computed(() => {
    if (form.method === "standard" && !isStandardArray(form.scores))
        return `Le tableau standard est ${STANDARD_ARRAY.join(", ")}.`;
    if (form.method === "points") {
        const cost = pointBuyCost(form.scores);
        if (cost === null) return "Achat de points : valeurs de 8 à 15.";
        if (cost > POINT_BUY_BUDGET) return `Achat de points : ${cost} points sur ${POINT_BUY_BUDGET}.`;
    }
    return "";
});
const pointsUsed = computed(() => pointBuyCost(form.scores));

watch(
    () => form.backgroundId,
    () => {
        form.plusTwo = "";
        form.plusOne = "";
    },
);
watch(
    () => form.classId,
    () => {
        form.skills = [];
    },
);

function toggleSkill(skill: Skill): void {
    if (form.skills.includes(skill)) form.skills = form.skills.filter((entry) => entry !== skill);
    else if (form.skills.length < skillChoice.value.count) form.skills = [...form.skills, skill];
}

async function rollScores(): Promise<void> {
    const game = useApi();
    for (const ability of ABILITIES) {
        const outcome = await game.dice.roll("4d6kh3", {
            label: `${form.name || "Personnage"} : ${terms.abilities[ability]}`,
        });
        form.scores[ability] = outcome.total;
    }
}

function create(): void {
    error.value = "";
    if (!form.name.trim()) return void (error.value = "Donner un nom au personnage.");
    if (scoreProblem.value) return void (error.value = scoreProblem.value);
    if (!validBackgroundBonus(form.backgroundId, bonus.value))
        return void (error.value = "Choisir les bonus d'historique (+2/+1 ou +1/+1/+1).");
    if (form.skills.length !== skillChoice.value.count)
        return void (error.value = `Choisir ${skillChoice.value.count} compétences de classe.`);
    update((draft) => {
        const species = srd.species.find((entry) => entry.id === form.speciesId)!;
        let next: CharacterBuild = {
            ...draft.build,
            name: form.name.trim(),
            classes: [{ id: form.classId, level: 1 }],
            species: { name: species.name.fr ?? species.id, srd: species.id },
            lineage: form.lineageId
                ? {
                      name: lineages.value.find((entry) => entry.index === form.lineageId)?.name ?? form.lineageId,
                      srd: form.lineageId,
                  }
                : null,
            baseAbilities: { ...form.scores },
            savingThrows: undefined,
            skills: Object.fromEntries(form.skills.map((skill) => [skill, 1])),
        };
        next = applyBackground(next, form.backgroundId, bonus.value);
        const synced = syncPlay({ ...draft, build: next });
        return { ...synced, play: { ...synced.play, hp: { ...synced.play.hp, current: synced.play.hp.max } } };
    });
}

// --- Montée de niveau --------------------------------------------------------------------------------------------

const level = reactive({
    classId: "",
    hpMode: "average" as "average" | "roll",
    hpRoll: 1,
    subclass: "",
    improvement: "asi" as "asi" | "feat",
    asiTwo: "" as Ability | "",
    asiOne: "" as Ability | "",
    feat: "",
});
watch(
    build,
    (value) => {
        if (!level.classId && value.classes[0]) level.classId = value.classes[0].id;
    },
    { immediate: true },
);
const info = computed(() => (level.classId ? nextLevelInfo(build.value, level.classId) : null));
const problems = computed(() => (level.classId ? multiclassProblems(build.value, level.classId) : []));
const subclasses = computed(() => srd.subclasses.filter((subclass) => subclass.class === level.classId));
const hitDie = computed(() => CLASSES[level.classId]?.hitDie ?? 8);

async function rollHp(): Promise<void> {
    const outcome = await useApi().dice.roll(`1d${hitDie.value}`, {
        label: `${build.value.name} : PV du niveau ${info.value?.level ?? ""}`,
    });
    level.hpRoll = outcome.total;
    level.hpMode = "roll";
}

function applyLevel(): void {
    error.value = "";
    if (!info.value) return;
    try {
        update((draft) => {
            let next = levelUp(
                draft.build,
                level.classId,
                level.hpMode === "average" ? { kind: "average" } : { kind: "roll", value: level.hpRoll },
            );
            if (info.value!.subclassChoice && level.subclass) {
                const srdSubclass = subclasses.value.find((entry) => entry.id === level.subclass);
                next = {
                    ...next,
                    classes: next.classes.map((entry) =>
                        entry.id === level.classId
                            ? {
                                  ...entry,
                                  subclass: srdSubclass
                                      ? { name: srdSubclass.name.fr ?? srdSubclass.id, srd: srdSubclass.id }
                                      : { name: level.subclass },
                              }
                            : entry,
                    ),
                };
            }
            if (info.value!.abilityScoreImprovement || info.value!.epicBoon) {
                if (level.improvement === "asi") {
                    const increases = { ...next.abilityIncreases };
                    if (level.asiTwo && !level.asiOne) increases[level.asiTwo] = (increases[level.asiTwo] ?? 0) + 2;
                    else {
                        if (level.asiTwo) increases[level.asiTwo] = (increases[level.asiTwo] ?? 0) + 1;
                        if (level.asiOne) increases[level.asiOne] = (increases[level.asiOne] ?? 0) + 1;
                    }
                    next = { ...next, abilityIncreases: increases };
                } else if (level.feat) {
                    const feat = srd.feats.find((entry) => entry.id === level.feat);
                    next = {
                        ...next,
                        feats: [
                            ...next.feats,
                            feat ? { name: feat.name.fr ?? feat.id, srd: feat.id } : { name: level.feat },
                        ],
                    };
                }
            }
            return syncPlay({ ...draft, build: next });
        });
        level.subclass = "";
        level.asiTwo = "";
        level.asiOne = "";
        level.feat = "";
    } catch (err) {
        error.value = err instanceof Error ? err.message : String(err);
    }
}

function setXp(value: number): void {
    update((draft) => {
        draft.build.xp = Math.max(0, Math.floor(value));
    });
}
</script>

<template>
    <div class="build-tab">
        <p v-if="error" class="error" data-testid="build-error">{{ error }}</p>

        <template v-if="creating">
            <h3>Création du personnage</h3>
            <div class="row">
                <label>Nom <input v-model="form.name" type="text" data-testid="create-name" /></label>
                <label>
                    Classe
                    <select v-model="form.classId" data-testid="create-class">
                        <option v-for="klass of srd.classes" :key="klass.id" :value="klass.id">
                            {{ klass.name.fr }}
                        </option>
                    </select>
                </label>
                <label>
                    Espèce
                    <select v-model="form.speciesId" data-testid="create-species">
                        <option v-for="species of srd.species" :key="species.id" :value="species.id">
                            {{ species.name.fr }}
                        </option>
                    </select>
                </label>
                <label v-if="lineages.length > 0">
                    Lignage
                    <select v-model="form.lineageId">
                        <option value="">—</option>
                        <option v-for="lineage of lineages" :key="lineage.index" :value="lineage.index">
                            {{ lineage.name }}
                        </option>
                    </select>
                </label>
                <label>
                    Historique
                    <select v-model="form.backgroundId" data-testid="create-background">
                        <option v-for="entry of srd.backgrounds" :key="entry.id" :value="entry.id">
                            {{ entry.name.fr }}
                        </option>
                    </select>
                </label>
            </div>

            <h4>Bonus d'historique</h4>
            <div class="row">
                <label><input v-model="form.bonusMode" type="radio" value="2-1" /> +2 / +1</label>
                <label><input v-model="form.bonusMode" type="radio" value="1-1-1" /> +1 / +1 / +1</label>
                <template v-if="form.bonusMode === '2-1'">
                    <label>
                        +2
                        <select v-model="form.plusTwo" data-testid="create-plus-two">
                            <option value="">—</option>
                            <option v-for="ability of background?.abilities ?? []" :key="ability" :value="ability">
                                {{ terms.abilities[ability] }}
                            </option>
                        </select>
                    </label>
                    <label>
                        +1
                        <select v-model="form.plusOne" data-testid="create-plus-one">
                            <option value="">—</option>
                            <option v-for="ability of background?.abilities ?? []" :key="ability" :value="ability">
                                {{ terms.abilities[ability] }}
                            </option>
                        </select>
                    </label>
                </template>
                <span v-else class="muted">{{
                    (background?.abilities ?? []).map((ability) => terms.abilities[ability]).join(", ")
                }}</span>
            </div>

            <h4>Caractéristiques</h4>
            <div class="row">
                <label><input v-model="form.method" type="radio" value="standard" /> tableau standard</label>
                <label
                    ><input v-model="form.method" type="radio" value="points" /> achat de points ({{
                        pointsUsed ?? "—"
                    }}/{{ POINT_BUY_BUDGET }})</label
                >
                <label><input v-model="form.method" type="radio" value="dice" /> 4d6</label>
                <button v-if="form.method === 'dice'" type="button" class="roll" @click="rollScores">
                    Lancer 4d6 × 6
                </button>
            </div>
            <div class="grid">
                <label v-for="ability of abilityList" :key="ability.id" class="box">
                    <h4>{{ ability.name }}</h4>
                    <input
                        v-model.number="form.scores[ability.id]"
                        type="number"
                        min="3"
                        max="20"
                        style="width: 4rem"
                        :data-score="ability.id"
                    />
                    <small class="muted"> + {{ bonus[ability.id] ?? 0 }}</small>
                </label>
            </div>
            <p v-if="scoreProblem" class="muted">{{ scoreProblem }}</p>

            <h4>Compétences de classe ({{ form.skills.length }}/{{ skillChoice.count }})</h4>
            <div class="row">
                <label v-for="skill of skillChoice.options" :key="skill">
                    <input
                        type="checkbox"
                        :checked="form.skills.includes(skill)"
                        :data-create-skill="skill"
                        @change="toggleSkill(skill)"
                    />
                    {{ terms.skills[skill] }}
                </label>
            </div>
            <p class="muted">
                Historique : {{ background?.skills.map((skill) => terms.skills[skill]).join(", ") }} · don d'origine
                inclus.
            </p>
            <button type="button" data-testid="create-submit" @click="create">Créer le personnage</button>
        </template>

        <template v-else>
            <h3>Montée de niveau</h3>
            <div class="row">
                <label>
                    Classe
                    <select v-model="level.classId" data-testid="level-class">
                        <option v-for="klass of srd.classes" :key="klass.id" :value="klass.id">
                            {{ klass.name.fr
                            }}{{
                                build.classes.find((entry) => entry.id === klass.id)
                                    ? ` (niveau ${build.classes.find((entry) => entry.id === klass.id)!.level})`
                                    : ""
                            }}
                        </option>
                    </select>
                </label>
                <span v-if="info"
                    >→ niveau {{ info.level }} du personnage, {{ className(level.classId) }} {{ info.classLevel }}</span
                >
            </div>
            <p v-for="problem of problems" :key="problem" class="error">{{ problem }}</p>
            <template v-if="info && problems.length === 0 && info.level <= 20">
                <p v-if="info.features.length > 0">
                    Aptitudes : {{ info.features.map((feature) => feature.name).join(", ") }}
                </p>
                <div class="row">
                    <span>PV (d{{ hitDie }} {{ conHpBonus(build) >= 0 ? "+" : "" }}{{ conHpBonus(build) }} Con) :</span>
                    <label
                        ><input v-model="level.hpMode" type="radio" value="average" /> moyenne ({{
                            hitDie / 2 + 1
                        }})</label
                    >
                    <label><input v-model="level.hpMode" type="radio" value="roll" /> jet</label>
                    <input
                        v-if="level.hpMode === 'roll'"
                        v-model.number="level.hpRoll"
                        type="number"
                        min="1"
                        :max="hitDie"
                        style="width: 4rem"
                    />
                    <button type="button" class="roll" @click="rollHp">Lancer 1d{{ hitDie }}</button>
                </div>
                <div v-if="info.subclassChoice" class="row">
                    <label>
                        Sous-classe
                        <select v-model="level.subclass" data-testid="level-subclass">
                            <option value="">—</option>
                            <option v-for="subclass of subclasses" :key="subclass.id" :value="subclass.id">
                                {{ subclass.name.fr }}
                            </option>
                        </select>
                    </label>
                    <input v-model="level.subclass" type="text" placeholder="ou sous-classe maison" />
                </div>
                <div v-if="info.abilityScoreImprovement || info.epicBoon" class="row">
                    <label
                        ><input v-model="level.improvement" type="radio" value="asi" />
                        {{ info.epicBoon ? "Amélioration" : "Amélioration de caractéristique" }}</label
                    >
                    <label
                        ><input v-model="level.improvement" type="radio" value="feat" />
                        {{ info.epicBoon ? "Don épique" : "Don" }}</label
                    >
                    <template v-if="level.improvement === 'asi'">
                        <select v-model="level.asiTwo">
                            <option value="">—</option>
                            <option v-for="ability of abilityList" :key="ability.id" :value="ability.id">
                                {{ ability.name }}
                            </option>
                        </select>
                        <select v-model="level.asiOne">
                            <option value="">(+2 sur la première)</option>
                            <option v-for="ability of abilityList" :key="ability.id" :value="ability.id">
                                {{ ability.name }}
                            </option>
                        </select>
                    </template>
                    <template v-else>
                        <select v-model="level.feat">
                            <option value="">—</option>
                            <option v-for="feat of srd.feats" :key="feat.id" :value="feat.id">
                                {{ feat.name.fr }}
                            </option>
                        </select>
                        <input v-model="level.feat" type="text" placeholder="ou don maison" />
                    </template>
                </div>
                <button type="button" data-testid="level-submit" @click="applyLevel">
                    Monter au niveau {{ info.level }}
                </button>
            </template>
            <h3>Expérience</h3>
            <label
                >XP
                <input
                    type="number"
                    min="0"
                    :value="build.xp"
                    @change="setXp(Number(($event.target as HTMLInputElement).value))"
            /></label>
            <HomebrewRefs />
        </template>
    </div>
</template>
