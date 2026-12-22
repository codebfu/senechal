<script setup lang="ts">
// DM screen: private notes, quick reference (conditions, DCs, cover, actions), party overview,
// and the campaign export / import in JSON.
import { srd } from "@senechal/srd-data";
import { onMounted, ref } from "vue";

import { content } from "../content";
import { conditionList } from "../labels";
import { useApi } from "../state";

import { ALL_BLOCKS, screen } from "./blocks";
import { changeMember, members, refreshMembers } from "./members";
import { closeTool } from "./tools";

const Modal = useApi().components.Modal;
const tab = ref<"notes" | "reference" | "party" | "campaign">("notes");
const message = ref("");
onMounted(() => void refreshMembers());

let timer: ReturnType<typeof setTimeout> | undefined;
function setNotes(value: string): void {
    clearTimeout(timer);
    timer = setTimeout(() => {
        screen.write((data) => {
            data.notes = value;
        });
    }, 600);
}

const DCS = [
    ["Très facile", 5],
    ["Facile", 10],
    ["Moyenne", 15],
    ["Difficile", 20],
    ["Très difficile", 25],
    ["Presque impossible", 30],
] as const;

const COVER = [
    ["Abri partiel", "+2 à la CA et aux sauvegardes de Dextérité"],
    ["Abri important", "+5 à la CA et aux sauvegardes de Dextérité"],
    ["Abri total", "ne peut pas être ciblé directement"],
] as const;

const ACTIONS = [
    ["Attaque", "une attaque avec une arme ou à mains nues (plus avec Attaque supplémentaire)"],
    ["Magie", "lancer un sort, utiliser un objet magique ou une capacité magique"],
    ["Foncer", "déplacement supplémentaire égal à sa vitesse"],
    ["Se désengager", "pas d'attaque d'opportunité pendant le reste du tour"],
    ["Esquiver", "attaques contre soi avec désavantage, sauvegardes de Dex avec avantage"],
    ["Aider", "avantage au prochain test ou à la prochaine attaque d'un allié"],
    ["Se cacher", "test de Dextérité (Discrétion) DD 15, hors de vue"],
    ["Chercher", "test de Sagesse (Perception, Perspicacité, Médecine ou Survie)"],
    ["Étudier", "test d'Intelligence (Arcanes, Histoire, Investigation, Nature ou Religion)"],
    ["Influencer", "test de Charisme ou de Sagesse pour changer l'attitude d'un monstre"],
    ["Préparer", "une action déclenchée plus tard par une réaction"],
    ["Utiliser un objet", "utiliser un objet non magique ou interagir avec un second objet"],
] as const;

const conditions = conditionList.map((condition) => ({
    ...condition,
    text: srd.conditions.find((entry) => entry.id === condition.id)?.description.fr ?? [],
}));

// Campaign export / import
const fileInput = ref<HTMLInputElement>();

function exportCampaign(): void {
    const data = {
        format: "senechal-campagne",
        version: 1,
        exportedAt: new Date().toISOString(),
        blocks: Object.fromEntries([content, ...ALL_BLOCKS].map((block) => [block.name, block.data.value])),
        characters: Object.fromEntries(
            members.value
                .filter((member) => member.character !== null)
                .map((member) => [member.shape, member.character]),
        ),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `campagne-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
}

async function importCampaign(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (file === undefined) return;
    try {
        const data = JSON.parse(await file.text()) as {
            format?: string;
            blocks?: Record<string, unknown>;
            characters?: Record<string, unknown>;
        };
        if (data.format !== "senechal-campagne" || data.blocks === undefined) {
            throw new Error("Ce fichier n'est pas une sauvegarde de campagne Sénéchal");
        }
        const ok = await useApi().ui.modals.confirm(
            "Importer la campagne",
            "Le contenu maison, le journal, les tables, les documents, l'ambiance, le groupe et les fiches des membres présents seront remplacés.",
        );
        if (ok !== true) return;
        let restored = 0;
        for (const block of [content, ...ALL_BLOCKS]) {
            const value = data.blocks[block.name];
            if (value === undefined || block.block.value === undefined) continue;
            (block.write as (change: () => unknown) => void)(() => value);
            restored += 1;
        }
        await refreshMembers();
        let sheets = 0;
        for (const [shape, character] of Object.entries(data.characters ?? {})) {
            if (changeMember(shape, () => character as never)) sheets += 1;
        }
        message.value = `${restored} ensemble(s) de données et ${sheets} fiche(s) restaurés.`;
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
                <h2>Écran du MJ</h2>
                <button type="button" class="tool-close" title="Fermer" @click="closeTool">✕</button>
            </div>
        </template>
        <div id="senechal-screen" class="tool-body">
            <nav class="tabs">
                <button type="button" :class="{ active: tab === 'notes' }" @click="tab = 'notes'">Notes privées</button>
                <button
                    type="button"
                    :class="{ active: tab === 'reference' }"
                    data-tab="reference"
                    @click="tab = 'reference'"
                >
                    Aide-mémoire
                </button>
                <button type="button" :class="{ active: tab === 'party' }" data-tab="party" @click="tab = 'party'">
                    Groupe
                </button>
                <button
                    type="button"
                    :class="{ active: tab === 'campaign' }"
                    data-tab="campaign"
                    @click="tab = 'campaign'"
                >
                    Sauvegarde
                </button>
            </nav>

            <textarea
                v-if="tab === 'notes'"
                :value="screen.data.value.notes"
                rows="18"
                placeholder="Notes visibles par le MJ seul"
                data-field="notes"
                @input="setNotes(($event.target as HTMLTextAreaElement).value)"
            />

            <template v-if="tab === 'reference'">
                <h3>Degrés de difficulté</h3>
                <table>
                    <tr v-for="[name, dc] of DCS" :key="name">
                        <td>{{ name }}</td>
                        <td>DD {{ dc }}</td>
                    </tr>
                </table>
                <h3>Abri</h3>
                <table>
                    <tr v-for="[name, effect] of COVER" :key="name">
                        <td>{{ name }}</td>
                        <td>{{ effect }}</td>
                    </tr>
                </table>
                <h3>Actions</h3>
                <table>
                    <tr v-for="[name, effect] of ACTIONS" :key="name">
                        <td>{{ name }}</td>
                        <td>{{ effect }}</td>
                    </tr>
                </table>
                <h3>États</h3>
                <details v-for="condition of conditions" :key="condition.id" :data-condition="condition.id">
                    <summary>{{ condition.name }}</summary>
                    <p v-for="(paragraph, index) of condition.text" :key="index">{{ paragraph }}</p>
                </details>
                <p class="muted">Texte des états : SRD 5.2.1 (traduction officielle), CC-BY-4.0.</p>
            </template>

            <template v-if="tab === 'party'">
                <p v-if="members.length === 0" class="muted">
                    Le groupe est vide (clic droit sur un token → « Ajouter au groupe »).
                </p>
                <table v-else>
                    <tr>
                        <th>Personnage</th>
                        <th>CA</th>
                        <th>PV</th>
                        <th>Perception</th>
                        <th>Perspicacité</th>
                        <th>Investigation</th>
                        <th>États</th>
                    </tr>
                    <tr v-for="member of members" :key="member.shape">
                        <td>{{ member.name }}</td>
                        <template v-if="member.evaluated && member.character">
                            <td>{{ member.evaluated.sheet.ac }}</td>
                            <td>
                                {{ member.character.play.hp.current }}/{{ member.character.play.hp.max }}
                                <span v-if="member.character.play.hp.temp">(+{{ member.character.play.hp.temp }})</span>
                            </td>
                            <td>{{ member.evaluated.sheet.passive.perception }}</td>
                            <td>{{ member.evaluated.sheet.passive.insight }}</td>
                            <td>{{ member.evaluated.sheet.passive.investigation }}</td>
                            <td>
                                {{
                                    member.character.play.conditions
                                        .map((id) => conditionList.find((entry) => entry.id === id)?.name ?? id)
                                        .join(", ")
                                }}
                            </td>
                        </template>
                        <td v-else colspan="6" class="muted">pas encore de fiche</td>
                    </tr>
                </table>
            </template>

            <template v-if="tab === 'campaign'">
                <p>
                    Sauvegarde de la campagne en JSON : contenu maison, journal (public et secret), tables aléatoires,
                    rencontres, documents, ambiance, groupe et fiches des membres du groupe. Les cartes et les tokens
                    restent dans les sauvegardes du serveur.
                </p>
                <div class="row">
                    <button type="button" data-action="export-campaign" @click="exportCampaign">
                        Exporter la campagne
                    </button>
                    <button type="button" @click="fileInput?.click()">Importer une sauvegarde…</button>
                    <input ref="fileInput" type="file" accept=".json" hidden @change="importCampaign" />
                </div>
                <p v-if="message" class="muted">{{ message }}</p>
            </template>
        </div>
    </component>
</template>
