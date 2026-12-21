<script lang="ts" setup>
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import type { DiceRollMeta } from "./types";

// Étiquettes d'un jet : saisi avec de vrais dés, visibilité restreinte, lancé par le MJ pour un joueur
const props = defineProps<{ meta: DiceRollMeta; player: string }>();

const { t } = useI18n();

const visibility = computed(() => {
    if (props.meta.shareWith === "dm") return t("senechal.dice.tags.dm");
    if (props.meta.shareWith === "none") return t("senechal.dice.tags.private");
    if (props.meta.shareWith === "players") {
        return t("senechal.dice.tags.players", { players: props.meta.targets.join(", ") });
    }
    return undefined;
});
</script>

<template>
    <span class="senechal-dice-tags">
        <span v-if="meta.rolledBy !== player" class="tag" :title="t('senechal.dice.tags.rolled_by_title')">
            {{ t("senechal.dice.tags.rolled_by", { user: meta.rolledBy }) }}
        </span>
        <span v-if="meta.manual" class="tag manual" :title="t('senechal.dice.tags.manual_title')">
            {{ t("senechal.dice.tags.manual") }}
        </span>
        <span v-if="visibility !== undefined" class="tag">{{ visibility }}</span>
    </span>
</template>

<style scoped lang="scss">
.senechal-dice-tags {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.25rem;

    .tag {
        padding: 0 0.3rem;
        border-radius: 0.25rem;
        background-color: rgba(0, 0, 0, 0.08);
        font-size: 75%;
        white-space: nowrap;
    }

    .manual {
        background-color: rgba(255, 152, 0, 0.25);
    }
}
</style>
