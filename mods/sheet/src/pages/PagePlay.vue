<script setup lang="ts">
import { type Condition, MAX_EXHAUSTION } from "@senechal/rules-5e";
import { computed } from "vue";

import { conditionList } from "../labels";
import { character, update } from "../state";
import EffectsTab from "../tabs/EffectsTab.vue";
import ShapeChange from "../tabs/ShapeChange.vue";

import { openRule } from "./actions";

const play = computed(() => character.value!.play);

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

function setNotes(value: string): void {
    update((draft) => {
        draft.play.notes = value;
    });
}
</script>

<template>
    <div class="paper-page page-play">
        <section class="frame boxed" id="sheet-effects">
            <h4>États</h4>
            <div class="condition-grid">
                <label v-for="condition of conditionList" :key="condition.id" class="small-check">
                    <input
                        type="checkbox"
                        :checked="play.conditions.includes(condition.id)"
                        :data-condition="condition.id"
                        @change="toggleCondition(condition.id)"
                    />
                    <a href="#" @click.prevent="openRule($event, `condition.${condition.id}`)">{{ condition.name }}</a>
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
                        <option v-for="level of MAX_EXHAUSTION + 1" :key="level" :value="level - 1">
                            {{ level - 1 }}
                        </option>
                    </select>
                </label>
                <span v-if="play.exhaustion >= MAX_EXHAUSTION" class="error">Épuisement 6 : mort</span>
            </div>
            <ShapeChange />
        </section>
        <section class="frame boxed">
            <h4>Effets</h4>
            <EffectsTab />
        </section>
        <section class="frame boxed">
            <h4>Notes de jeu</h4>
            <textarea
                rows="8"
                :value="play.notes"
                data-testid="play-notes"
                @change="setNotes(($event.target as HTMLTextAreaElement).value)"
            ></textarea>
        </section>
    </div>
</template>
