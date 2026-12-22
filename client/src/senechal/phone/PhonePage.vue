<script setup lang="ts">
// Sénéchal (C6) : page téléphone, squelette du lot 1
// - choix du personnage (token) ;
// - plateau de dés tirés par le serveur et derniers jets visibles par le joueur ;
// - demande de prise de contrôle du MJ (accepter, refuser, reprendre la main) et « voir comme ».
// - fiche du personnage choisi (lot 3), en vue compacte ou complète.
// La carte n'est pas affichée sur téléphone.
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import { useToast } from "vue-toastification";

import type { DiceRollRequest } from "../../apiTypes";
import { dxMathSyntax, resolveDiceMath } from "../../game/systems/dice/math";
import { coreStore } from "../../store/core";

import { answerOnPhone, connectPhone, disconnectPhone, phoneState, rollOnPhone, takeBackOnPhone } from "./connection";
import { setPrefersFullView } from "./device";
import PhoneSheet from "./PhoneSheet.vue";

const { t } = useI18n();
const toast = useToast();
const route = useRoute();
const router = useRouter();

const creator = decodeURIComponent(route.params.creator as string);
const room = decodeURIComponent(route.params.room as string);
const username = coreStore.state.username;

// Horloge du compte à rebours de la demande du MJ
const now = ref(Date.now());
let clock: number | undefined;

onMounted(() => {
    connectPhone(creator, room, username);
    clock = window.setInterval(() => {
        now.value = Date.now();
    }, 500);
});

onUnmounted(() => {
    window.clearInterval(clock);
    disconnectPhone();
});

async function fullView(): Promise<void> {
    setPrefersFullView(true);
    await router.push({ name: "game", params: route.params });
}

// Personnage
const tokenKey = `senechal.phone.token.${creator}/${room}`;
const token = ref(localStorage.getItem(tokenKey) ?? "");
watch(token, (value) => localStorage.setItem(tokenKey, value));
const tokenName = computed(() => phoneState.tokens.find((tk) => tk.uuid === token.value)?.name ?? "");

// Prise de contrôle
const pending = computed(() =>
    phoneState.takeovers.find((takeover) => takeover.player === username && takeover.status === "pending"),
);
const active = computed(() =>
    phoneState.takeovers.find((takeover) => takeover.player === username && takeover.status === "active"),
);

function secondsLeft(deadline: string): number {
    return Math.max(0, Math.ceil((Date.parse(deadline) - now.value) / 1000));
}

async function run(action: () => Promise<void>): Promise<void> {
    try {
        await action();
    } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
    }
}

// Dés
const DICE = [4, 6, 8, 10, 12, 20, 100];
const expression = ref("");
const shareWith = ref<DiceRollRequest["shareWith"]>("all");
const rolling = ref(false);

function addDie(sides: number): void {
    const pattern = new RegExp(`(^|[+-])(\\d*)d${sides}(?![0-9])`);
    const match = pattern.exec(expression.value);
    if (match === null) {
        expression.value = expression.value === "" ? `1d${sides}` : `${expression.value}+1d${sides}`;
        return;
    }
    const count = (match[2] === "" ? 1 : Number.parseInt(match[2]!, 10)) + 1;
    expression.value =
        expression.value.slice(0, match.index) +
        `${match[1]}${count}d${sides}` +
        expression.value.slice(match.index + match[0].length);
}

function addModifier(delta: number): void {
    const match = /([+-])(\d+)$/.exec(expression.value);
    let value = delta;
    let base = expression.value;
    if (match !== null && !/d\d+$/.test(expression.value)) {
        value += (match[1] === "-" ? -1 : 1) * Number.parseInt(match[2]!, 10);
        base = expression.value.slice(0, match.index);
    }
    if (base === "") base = "1d20";
    expression.value = value === 0 ? base : `${base}${value > 0 ? "+" : "-"}${Math.abs(value)}`;
}

async function roll(input: string): Promise<void> {
    if (input.trim() === "" || rolling.value) return;
    rolling.value = true;
    try {
        const resolved = await resolveDiceMath(input, dxMathSyntax);
        const result = await rollOnPhone({ expression: resolved, input, shareWith: shareWith.value, targets: [] });
        navigator.vibrate?.(50);
        lastRollId.value = result.id;
    } catch (error) {
        toast.error(error instanceof Error ? error.message : String(error));
    } finally {
        rolling.value = false;
    }
}

const lastRollId = ref<number>();
const lastRoll = computed(() => phoneState.rolls.find((r) => r.id === lastRollId.value));

function shareLabel(share: DiceRollRequest["shareWith"]): string {
    return t(`senechal.phone.share.${share}`);
}
</script>

<template>
    <div id="senechal-phone">
        <header>
            <div class="title">
                <div class="room">{{ phoneState.roomName || room }}</div>
                <div class="who">
                    {{ username }}<template v-if="tokenName"> · {{ tokenName }}</template>
                    <span v-if="!phoneState.connected" class="offline">{{ t("senechal.phone.offline") }}</span>
                </div>
            </div>
            <button id="senechal-phone-full-view" class="link" @click="fullView">
                {{ t("senechal.phone.full_view") }}
            </button>
        </header>

        <div v-if="phoneState.viewedBy.length > 0" id="senechal-phone-viewed-by" class="banner view">
            {{ t("senechal.takeover.viewed_by", { dm: phoneState.viewedBy.join(", ") }) }}
        </div>

        <!-- Demande de prise de contrôle -->
        <section v-if="pending" id="senechal-phone-takeover-request" class="card alert">
            <p>{{ t("senechal.takeover.request", { dm: pending.dm }) }}</p>
            <p class="small">{{ t("senechal.takeover.auto_grant_in", { seconds: secondsLeft(pending.deadline) }) }}</p>
            <div class="row">
                <button class="primary" @click="run(() => answerOnPhone(pending!.id, true))">
                    {{ t("senechal.takeover.accept") }}
                </button>
                <button @click="run(() => answerOnPhone(pending!.id, false))">
                    {{ t("senechal.takeover.refuse") }}
                </button>
            </div>
        </section>
        <section v-if="active" id="senechal-phone-takeover-active" class="card alert">
            <p>{{ t("senechal.takeover.active", { dm: active.dm }) }}</p>
            <button class="primary" @click="run(() => takeBackOnPhone(active!.id))">
                {{ t("senechal.takeover.take_back") }}
            </button>
        </section>

        <!-- Personnage -->
        <section class="card">
            <label class="field">
                {{ t("senechal.phone.character") }}
                <select id="senechal-phone-token" v-model="token">
                    <option value="">{{ t("senechal.phone.no_character") }}</option>
                    <option v-for="tk of phoneState.tokens" :key="tk.uuid" :value="tk.uuid">
                        {{ tk.name || t("senechal.phone.unnamed") }} ({{
                            tk.location || t("senechal.phone.not_placed")
                        }})
                    </option>
                </select>
            </label>
            <p v-if="phoneState.tokens.length === 0" class="small">{{ t("senechal.phone.no_token") }}</p>
        </section>

        <PhoneSheet :token="token" :share-with="shareWith" @rolled="lastRollId = $event" />

        <!-- Dés -->
        <section class="card dice">
            <p v-if="!phoneState.diceEnabled" class="small">{{ t("senechal.phone.dice_disabled") }}</p>
            <template v-else>
                <div class="quick">
                    <button @click="roll('1d20')">1d20</button>
                    <button @click="roll('2d20kh1')">{{ t("senechal.phone.advantage") }}</button>
                    <button @click="roll('2d20kl1')">{{ t("senechal.phone.disadvantage") }}</button>
                </div>
                <div class="dice-grid">
                    <button v-for="sides of DICE" :key="sides" :data-die="sides" @click="addDie(sides)">
                        d{{ sides }}
                    </button>
                    <button @click="addModifier(-1)">−1</button>
                    <button @click="addModifier(1)">+1</button>
                </div>
                <form class="row" @submit.prevent="roll(expression)">
                    <input
                        id="senechal-phone-expression"
                        v-model="expression"
                        type="text"
                        inputmode="text"
                        autocomplete="off"
                        :placeholder="t('senechal.phone.expression')"
                    />
                    <button type="button" :aria-label="t('senechal.phone.clear')" @click="expression = ''">✕</button>
                </form>
                <div class="share">
                    <label v-for="share of ['all', 'dm', 'none'] as const" :key="share">
                        <input v-model="shareWith" type="radio" :value="share" />
                        {{ shareLabel(share) }}
                    </label>
                </div>
                <button id="senechal-phone-roll" class="primary big" :disabled="rolling" @click="roll(expression)">
                    {{ t("senechal.phone.roll") }}
                </button>
                <div v-if="lastRoll" id="senechal-phone-last" class="last">
                    <div class="total">{{ lastRoll.total }}</div>
                    <div class="small">{{ lastRoll.input }} : {{ lastRoll.details }}</div>
                </div>
            </template>
        </section>

        <!-- Derniers jets -->
        <section class="card">
            <h3>{{ t("senechal.phone.history") }}</h3>
            <ul id="senechal-phone-history">
                <li v-for="r of phoneState.rolls" :key="r.id">
                    <span class="total">{{ r.total }}</span>
                    <span class="input">{{ r.input }}</span>
                    <span class="small">
                        {{ r.player }}
                        <template v-if="r.rolledBy !== r.player">
                            ({{ t("senechal.dice.tags.rolled_by", { user: r.rolledBy }) }})
                        </template>
                        <template v-if="r.manual"> · {{ t("senechal.dice.tags.manual") }}</template>
                        <template v-if="r.shareWith !== 'all'"> · {{ shareLabel(r.shareWith) }}</template>
                    </span>
                </li>
            </ul>
        </section>
    </div>
</template>

<style scoped lang="scss">
// Tout l'écran, avec son propre défilement (PlanarAlly fige le corps de la page)
#senechal-phone {
    position: fixed;
    inset: 0;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    background-color: #f2f2f2;
    font-size: 1rem;
    padding-bottom: 2rem;
    box-sizing: border-box;
}

header {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.6rem 0.8rem;
    background-color: #82c8a0;

    .room {
        font-weight: bold;
    }

    .who {
        font-size: 0.85rem;
    }

    .offline {
        margin-left: 0.4rem;
        color: #8b0000;
    }
}

button {
    font-size: 1rem;
    padding: 0.6rem 0.8rem;
    border: 1px solid #999;
    border-radius: 0.4rem;
    background-color: white;
    cursor: pointer;
    touch-action: manipulation;
}

button.link {
    background: none;
    border: none;
    text-decoration: underline;
    padding: 0.3rem;
}

button.primary {
    background-color: #82c8a0;
    border-color: #4a8b66;
    font-weight: bold;
}

button.big {
    width: 100%;
    font-size: 1.3rem;
    padding: 0.8rem;
}

.banner {
    padding: 0.4rem 0.8rem;
    text-align: center;

    &.view {
        background-color: #d7e3fc;
    }
}

.card {
    background-color: white;
    margin: 0.6rem;
    padding: 0.8rem;
    border-radius: 0.5rem;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    display: flex;
    flex-direction: column;
    gap: 0.6rem;

    &.alert {
        border: 2px solid #c9a227;
        background-color: #fff3cd;
    }

    p {
        margin: 0;
    }

    h3 {
        margin: 0;
    }
}

.small {
    font-size: 0.85rem;
    color: #555;
}

.row {
    display: flex;
    gap: 0.5rem;

    input {
        flex: 1;
        min-width: 0;
    }
}

.field {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
}

input,
select {
    font-size: 1rem;
    padding: 0.5rem;
}

.quick {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
}

.dice-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
}

.share {
    display: flex;
    justify-content: space-around;
}

.last {
    text-align: center;

    .total {
        font-size: 3rem;
        font-weight: bold;
    }
}

#senechal-phone-history {
    list-style: none;
    margin: 0;
    padding: 0;

    li {
        display: grid;
        grid-template-columns: 3.5rem 1fr;
        column-gap: 0.5rem;
        padding: 0.4rem 0;
        border-bottom: 1px solid #eee;

        .total {
            grid-row: span 2;
            font-size: 1.5rem;
            font-weight: bold;
            text-align: center;
            align-self: center;
        }
    }
}
</style>
