<script setup lang="ts">
import { type ImportResult, exportAidedd, importAidedd } from "@senechal/aidedd";
import { type CharacterBuild, syncPlay } from "@senechal/character";
import { computed, ref, shallowRef } from "vue";

import { abilityList, className } from "../labels";
import { character, update } from "../state";

const STATUS: Record<string, string> = {
    srd: "SRD",
    custom: "à compléter",
    disabled: "désactivé",
    kept: "conservé",
    unresolved: "non reconnu",
};

const result = shallowRef<ImportResult | null>(null);
const xml = ref("");
const error = ref("");
const done = ref("");
const isUpdate = computed(() => (character.value?.build.classes.length ?? 0) > 0);

async function load(event: Event): Promise<void> {
    error.value = "";
    done.value = "";
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
        xml.value = await file.text();
        result.value = importAidedd(xml.value);
    } catch (err) {
        result.value = null;
        error.value = err instanceof Error ? err.message : String(err);
    }
}

function summary(build: CharacterBuild): Record<string, string> {
    return {
        Nom: build.name,
        Classes: build.classes
            .map((entry) => `${className(entry.id)} ${entry.level}${entry.subclass ? ` (${entry.subclass.name})` : ""}`)
            .join(" / "),
        Caractéristiques: abilityList
            .map(
                (ability) =>
                    `${ability.short} ${build.baseAbilities[ability.id] + (build.backgroundBonus[ability.id] ?? 0)}`,
            )
            .join(" "),
        Sorts: build.spells.map((spell) => spell.name).join(", "),
        Dons: build.feats.map((feat) => feat.name).join(", "),
        Équipement: build.inventory
            .map((item) => (item.quantity > 1 ? `${item.name} (${item.quantity})` : item.name))
            .join(", "),
        Monnaie: `${build.currency.gp} po`,
    };
}

const differences = computed(() => {
    if (!result.value || !isUpdate.value) return [];
    const before = summary(character.value!.build);
    const after = summary(result.value.build);
    return Object.keys(after)
        .filter((key) => before[key] !== after[key])
        .map((key) => ({ key, before: before[key], after: after[key] }));
});

/** Inventaire modifié en jeu depuis le dernier import : on le garde (état de jeu). */
const inventoryChangedInGame = computed(() => {
    const current = character.value;
    if (!current?.aidedd) return false;
    const imported = importAidedd(current.aidedd.xml).build.inventory;
    return (
        JSON.stringify(imported.map((item) => [item.srd ?? item.name, item.quantity])) !==
        JSON.stringify(current.build.inventory.map((item) => [item.srd ?? item.name, item.quantity]))
    );
});

function apply(): void {
    const imported = result.value;
    if (!imported) return;
    update((draft) => {
        const keepInventory = isUpdate.value && inventoryChangedInGame.value;
        const build: CharacterBuild = {
            ...imported.build,
            inventory: keepInventory ? draft.build.inventory : imported.build.inventory,
            customEffects: draft.build.customEffects,
            overrides: draft.build.overrides,
        };
        const next = syncPlay({ ...draft, build, aidedd: { xml: xml.value, importedAt: new Date().toISOString() } });
        if (!isUpdate.value) next.play.hp = { ...next.play.hp, current: next.play.hp.max };
        return next;
    });
    done.value = isUpdate.value ? "Personnage mis à jour depuis AideDD." : "Personnage importé.";
    result.value = null;
}

function download(): void {
    const current = character.value!;
    const blob = new Blob([exportAidedd(current)], { type: "application/xml" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${current.build.name || "personnage"}.xml`;
    link.click();
    URL.revokeObjectURL(link.href);
}
</script>

<template>
    <div class="aidedd-tab">
        <p class="muted">
            Fichiers XML enregistrés par le créateur de personnage 2024 d'AideDD. L'état de jeu (PV, emplacements,
            ressources, états, notes) est conservé lors d'une mise à jour.
        </p>
        <div class="row">
            <label>
                {{ isUpdate ? "Mettre à jour depuis un fichier AideDD" : "Importer un fichier AideDD" }}
                <input type="file" accept=".xml" data-testid="aidedd-file" @change="load" />
            </label>
            <button v-if="isUpdate" type="button" data-testid="aidedd-export" @click="download">
                Exporter vers AideDD
            </button>
        </div>
        <p v-if="error" class="error">{{ error }}</p>
        <p v-if="done" data-testid="aidedd-done">{{ done }}</p>

        <template v-if="result">
            <p v-for="warning of result.warnings" :key="warning" class="error">{{ warning }}</p>
            <template v-if="differences.length > 0">
                <h3>Différences</h3>
                <table>
                    <tbody>
                        <tr v-for="diff of differences" :key="diff.key">
                            <th>{{ diff.key }}</th>
                            <td class="muted">{{ diff.before }}</td>
                            <td>{{ diff.after }}</td>
                        </tr>
                    </tbody>
                </table>
                <p v-if="inventoryChangedInGame" class="muted">
                    L'inventaire a changé en jeu depuis le dernier import : il est conservé.
                </p>
            </template>
            <h3>Rapport d'import</h3>
            <table data-testid="aidedd-report">
                <thead>
                    <tr>
                        <th>Élément</th>
                        <th>Valeur</th>
                        <th>Traitement</th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="(item, index) of result.report" :key="index" :data-status="item.status">
                        <td>{{ item.section }}</td>
                        <td>{{ item.value }}</td>
                        <td>
                            {{ STATUS[item.status] }}<small v-if="item.note" class="muted"> — {{ item.note }}</small>
                        </td>
                    </tr>
                </tbody>
            </table>
            <button type="button" data-testid="aidedd-apply" @click="apply">
                {{ isUpdate ? "Appliquer la mise à jour" : "Importer ce personnage" }}
            </button>
        </template>
    </div>
</template>
