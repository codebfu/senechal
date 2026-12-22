<script setup lang="ts">
// Sénéchal : fenêtre d'import de carte (MJ) — Universal VTT et scènes Foundry
import { computed, ref, shallowRef, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useToast } from "vue-toastification";

import Modal from "../../core/components/modals/Modal.vue";

import { isMapFile, MAP_EXTENSIONS, parseMapFile } from "./parse";
import { placeMap } from "./place";
import { scaleMap } from "./scale";
import { droppedFiles, mapImportVisible } from "./state";
import { MapImportError, type ImportedMap } from "./types";
import { isSizeValid } from "./values";

const { t } = useI18n();
const toast = useToast();

const map = shallowRef<ImportedMap>();
const image = shallowRef<File>();
const name = ref("");
const newLocation = ref(true);
// Agrandissement demandé par rapport à la taille lue dans le fichier
const factor = ref(1);
const error = ref("");
const modal = useTemplateRef<{ container: HTMLDivElement | null }>("modal");
const busy = ref(false);

const columns = computed(() => round((map.value?.columns ?? 0) * factor.value));
const rows = computed(() => round((map.value?.rows ?? 0) * factor.value));
const ready = computed(
    () =>
        map.value !== undefined &&
        image.value !== undefined &&
        name.value.trim() !== "" &&
        isSizeValid(map.value.columns * factor.value, map.value.rows * factor.value),
);

function round(value: number): number {
    return Math.round(value * 100) / 100;
}

// Les proportions de l'image sont gardées : changer une dimension change l'autre
function resize(event: Event, original: number): void {
    factor.value = (event.target as HTMLInputElement).valueAsNumber / original;
}

function reset(): void {
    map.value = undefined;
    image.value = undefined;
    name.value = "";
    factor.value = 1;
    error.value = "";
}

function showError(cause: unknown): void {
    console.error(cause);
    error.value = t(`senechal.maps.errors.${cause instanceof MapImportError ? cause.code : "unexpected"}`);
}

async function readFiles(files: File[]): Promise<void> {
    reset();
    const file = files.find((f) => isMapFile(f));
    if (file === undefined) return;
    try {
        const parsed = await parseMapFile(file);
        map.value = parsed;
        name.value = parsed.name;
        // L'image d'une scène Foundry peut être choisie en même temps que la scène
        image.value = parsed.image ?? files.find((f) => f.type.startsWith("image/"));
    } catch (cause) {
        showError(cause);
    }
}

watch(
    mapImportVisible,
    async (visible) => {
        if (visible) await readFiles(droppedFiles.value);
        else reset();
        droppedFiles.value = [];
    },
    { immediate: true },
);

// La fenêtre s'allonge une fois la carte lue : elle remonte pour que ses boutons restent à l'écran
watch(
    map,
    () => {
        const container = modal.value?.container;
        if (!container) return;
        const box = container.getBoundingClientRect();
        if (box.bottom > window.innerHeight)
            container.style.top = `${Math.max(0, window.innerHeight - box.height) / 2}px`;
    },
    { flush: "post" },
);

function selected(event: Event): File[] {
    return [...((event.target as HTMLInputElement).files ?? [])];
}

function close(): void {
    if (!busy.value) mapImportVisible.value = false;
}

async function submit(): Promise<void> {
    if (busy.value || !ready.value || map.value === undefined || image.value === undefined) return;
    busy.value = true;
    error.value = "";
    try {
        await placeMap(scaleMap(map.value, factor.value), image.value, {
            name: name.value.trim(),
            newLocation: newLocation.value,
        });
        toast.success(t("senechal.maps.done", { name: name.value.trim() }));
        mapImportVisible.value = false;
    } catch (cause) {
        showError(cause);
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <Modal v-if="mapImportVisible" ref="modal" :visible="true" @close="close">
        <template #header="m">
            <div class="modal-header" draggable="true" @dragstart="m.dragStart" @dragend="m.dragEnd">
                {{ t("senechal.maps.title") }}
            </div>
        </template>
        <form id="senechal-map-import" @submit.prevent="submit">
            <label>
                {{ t("senechal.maps.file") }}
                <input
                    id="map-import-file"
                    type="file"
                    multiple
                    :accept="[...MAP_EXTENSIONS, 'image/*'].join(',')"
                    :disabled="busy"
                    @change="readFiles(selected($event))"
                />
            </label>
            <template v-if="map !== undefined">
                <div id="map-import-summary">
                    {{
                        t("senechal.maps.summary", {
                            columns: round(map.columns),
                            rows: round(map.rows),
                            walls: map.walls.length,
                            doors: map.doors.length,
                            lights: map.lights.length,
                        })
                    }}
                </div>
                <div v-for="warning of map.warnings" :key="warning" class="warning">
                    {{ t(`senechal.maps.warnings.${warning}`) }}
                </div>
                <label v-if="map.image === undefined">
                    {{ t("senechal.maps.image", { file: map.imageName ?? "?" }) }}
                    <input
                        id="map-import-image"
                        type="file"
                        accept="image/*"
                        :disabled="busy"
                        @change="image = selected($event)[0]"
                    />
                    <span v-if="image !== undefined">{{ image.name }}</span>
                </label>
                <label>
                    {{ t("senechal.maps.name") }}
                    <input id="map-import-name" v-model="name" type="text" :disabled="busy" />
                </label>
                <fieldset>
                    <legend>{{ t("senechal.maps.size") }}</legend>
                    <label>
                        {{ t("senechal.maps.columns") }}
                        <input
                            id="map-import-columns"
                            type="number"
                            min="0"
                            step="any"
                            :value="columns"
                            :disabled="busy"
                            @change="resize($event, map.columns)"
                        />
                    </label>
                    <label>
                        {{ t("senechal.maps.rows") }}
                        <input
                            id="map-import-rows"
                            type="number"
                            min="0"
                            step="any"
                            :value="rows"
                            :disabled="busy"
                            @change="resize($event, map.rows)"
                        />
                    </label>
                </fieldset>
                <label class="choice">
                    <input v-model="newLocation" type="radio" :value="true" :disabled="busy" />
                    {{ t("senechal.maps.new_location") }}
                </label>
                <label class="choice">
                    <input v-model="newLocation" type="radio" :value="false" :disabled="busy" />
                    {{ t("senechal.maps.current_location") }}
                </label>
            </template>
            <div v-if="error !== ''" id="map-import-error">{{ error }}</div>
            <div class="buttons">
                <button type="button" :disabled="busy" @click="close">{{ t("senechal.maps.cancel") }}</button>
                <button id="map-import-submit" type="submit" :disabled="!ready || busy">
                    {{ t(busy ? "senechal.maps.importing" : "senechal.maps.import") }}
                </button>
            </div>
        </form>
    </Modal>
</template>

<style scoped lang="scss">
.modal-header {
    background-color: #ff7052;
    padding: 10px;
    font-size: 20px;
    font-weight: bold;
    cursor: move;
}

form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    box-sizing: border-box;
    width: 28rem;
    max-height: calc(100vh - 4rem);
    padding: 1rem;
    overflow-y: auto;

    label {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;

        &.choice {
            flex-direction: row;
            align-items: center;

            input {
                flex: none;
                width: auto;
                margin: 0;
            }
        }
    }

    fieldset {
        display: flex;
        gap: 0.75rem;
        margin: 0;
        padding: 0.5rem;

        label {
            flex: 1;
            min-width: 0;
        }
    }

    .warning {
        font-style: italic;
    }

    #map-import-error {
        color: #b00020;
        font-weight: bold;
    }

    .buttons {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
    }
}
</style>
