<script setup lang="ts">
// The party (tokens added by the DM with a right click) and rewards: XP or milestones, coins and items
// sent straight into the characters' sheets.
import { type Coin, allEquipment, giveCoins, giveItem, giveXp, splitXp } from "@senechal/character";
import { srd } from "@senechal/srd-data";
import { computed, onMounted, reactive, ref } from "vue";

import { contentVersion } from "../contentVersion";
import { useApi } from "../state";

import { changeMember, members, refreshMembers, removeFromParty } from "./members";
import { closeTool } from "./tools";

const Modal = useApi().components.Modal;
const message = ref("");
onMounted(() => void refreshMembers());

const chosen = reactive(new Set<string>());
const targets = computed(() => members.value.filter((member) => chosen.has(member.shape) && member.character !== null));

function toggle(shape: string): void {
    if (chosen.has(shape)) chosen.delete(shape);
    else chosen.add(shape);
}

function chooseAll(): void {
    for (const member of members.value) if (member.character !== null) chosen.add(member.shape);
}

// XP
const xp = ref<number | null>(null);
const split = ref(true);

function rewardXp(): void {
    if (!xp.value || targets.value.length === 0) return;
    const each = split.value ? splitXp(xp.value, targets.value.length) : xp.value;
    for (const member of targets.value) changeMember(member.shape, (character) => giveXp(character, each));
    message.value = `${each} PX donnés à ${targets.value.map((member) => member.name).join(", ")}.`;
    xp.value = null;
}

// Coins
const coins = reactive<Record<Coin, number>>({ pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 });
const COINS: { id: Coin; label: string }[] = [
    { id: "pp", label: "pp" },
    { id: "gp", label: "po" },
    { id: "ep", label: "pe" },
    { id: "sp", label: "pa" },
    { id: "cp", label: "pc" },
];

function rewardCoins(): void {
    if (targets.value.length === 0) return;
    for (const member of targets.value) changeMember(member.shape, (character) => giveCoins(character, { ...coins }));
    message.value = `Pièces données à ${targets.value.map((member) => member.name).join(", ")}.`;
    for (const coin of COINS) coins[coin.id] = 0;
}

// Items
const query = ref("");
const quantity = ref(1);
const catalog = computed(() => {
    void contentVersion.value;
    return [
        ...allEquipment().map((item) => ({ id: item.id, name: item.name.fr ?? item.id })),
        ...srd.magicItems.map((item) => ({ id: item.id, name: item.name.fr ?? item.id })),
    ];
});
const suggestions = computed(() => {
    const needle = query.value.trim().toLowerCase();
    if (needle.length < 2) return [];
    return catalog.value.filter((item) => item.name.toLowerCase().includes(needle)).slice(0, 8);
});

function rewardItem(item: { id?: string; name: string }): void {
    if (targets.value.length === 0 || item.name.trim() === "") return;
    for (const member of targets.value) {
        changeMember(member.shape, (character) =>
            giveItem(
                character,
                { name: item.name, ...(item.id === undefined ? {} : { srd: item.id }) },
                quantity.value,
            ),
        );
    }
    message.value = `${quantity.value} × ${item.name} donné(s) à ${targets.value.map((member) => member.name).join(", ")}.`;
    query.value = "";
    quantity.value = 1;
}
</script>

<template>
    <component :is="Modal" :visible="true" :mask="false" extra-class="senechal-tool-modal" @close="closeTool">
        <template #header="{ dragStart, dragEnd }">
            <div class="tool-header" draggable="true" @dragstart="dragStart" @dragend="dragEnd">
                <h2>Groupe et récompenses</h2>
                <button type="button" class="tool-close" title="Fermer" @click="closeTool">✕</button>
            </div>
        </template>
        <div id="senechal-party" class="tool-body">
            <p v-if="members.length === 0" class="muted">
                Le groupe est vide : clic droit sur le token d'un personnage → « Ajouter au groupe ».
            </p>
            <table v-else>
                <tr>
                    <th><button type="button" title="Tout cocher" @click="chooseAll">✓</button></th>
                    <th>Personnage</th>
                    <th>Niveau</th>
                    <th>CA</th>
                    <th>PV</th>
                    <th>Perception passive</th>
                    <th>PX</th>
                    <th />
                </tr>
                <tr v-for="member of members" :key="member.shape" :data-member="member.name">
                    <td>
                        <input
                            type="checkbox"
                            :checked="chosen.has(member.shape)"
                            :disabled="member.character === null"
                            @change="toggle(member.shape)"
                        />
                    </td>
                    <td>{{ member.name }}</td>
                    <template v-if="member.evaluated && member.character">
                        <td>{{ member.evaluated.sheet.level }}</td>
                        <td>{{ member.evaluated.sheet.ac }}</td>
                        <td>{{ member.character.play.hp.current }}/{{ member.character.play.hp.max }}</td>
                        <td>{{ member.evaluated.sheet.passive.perception }}</td>
                        <td data-field="xp">{{ member.character.build.xp }}</td>
                    </template>
                    <td v-else colspan="5" class="muted">pas encore de fiche</td>
                    <td>
                        <button type="button" title="Retirer du groupe" @click="removeFromParty(member.shape)">
                            ✕
                        </button>
                    </td>
                </tr>
            </table>

            <p v-if="message" class="muted" data-testid="party-message">{{ message }}</p>
            <h3>Récompenses pour les personnages cochés</h3>
            <div class="row">
                <label
                    >PX <input v-model.number="xp" type="number" min="0" class="short" data-field="reward-xp"
                /></label>
                <label><input v-model="split" type="checkbox" /> répartir entre eux</label>
                <button type="button" data-action="reward-xp" @click="rewardXp">Donner les PX</button>
            </div>
            <div class="row">
                <label v-for="coin of COINS" :key="coin.id">
                    {{ coin.label }} <input v-model.number="coins[coin.id]" type="number" class="short" />
                </label>
                <button type="button" @click="rewardCoins">Donner les pièces</button>
            </div>
            <div class="row">
                <input v-model="query" placeholder="Objet (SRD, maison ou texte libre)" data-field="reward-item" />
                <input v-model.number="quantity" type="number" min="1" class="short" />
                <button type="button" @click="rewardItem({ name: query })">Donner tel quel</button>
            </div>
            <div v-if="suggestions.length > 0" class="row">
                <button v-for="item of suggestions" :key="item.id" type="button" @click="rewardItem(item)">
                    {{ item.name }}
                </button>
            </div>
        </div>
    </component>
</template>
