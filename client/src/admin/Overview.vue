<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import BarChart from "./BarChart.vue";
import { socket } from "./socket";
import type { AdminOverview, DailyActivity } from "./types";

// Sénéchal (C12): translated texts
const { t } = useI18n();

const colors = {
    playTime: "#77d6c9",
    players: "#7ec8ff",
    campaigns: "#b99cff",
    newUsers: "#d9b45f",
    newCampaigns: "#e58f6b",
};

const overview = ref<AdminOverview>();
const loading = ref(true);
const failed = ref(false);

const dayLabels = computed(() => overview.value?.dailyActivity.map((day) => formatDay(day.date)) ?? []);

function daily(key: Exclude<keyof DailyActivity, "date">): number[] {
    return overview.value?.dailyActivity.map((day) => day[key]) ?? [];
}

const maxPlayTime = computed(() => Math.max(0, ...(overview.value?.dailyActivity.map((day) => day.playTime) ?? [])));
const maxUsage = computed(() =>
    Math.max(0, ...(overview.value?.dailyActivity.flatMap((day) => [day.connectedPlayers, day.activeCampaigns]) ?? [])),
);
const maxGrowth = computed(() =>
    Math.max(0, ...(overview.value?.dailyActivity.flatMap((day) => [day.newUsers, day.newCampaigns]) ?? [])),
);

async function load(): Promise<void> {
    loading.value = true;
    failed.value = false;
    try {
        // The server groups the chart per day in the admin's timezone
        const utcOffsetMinutes = -new Date().getTimezoneOffset();
        overview.value = (await socket.emitWithAck("Stats.Overview", utcOffsetMinutes)) as AdminOverview;
        failed.value = overview.value === undefined;
    } catch {
        failed.value = true;
    } finally {
        loading.value = false;
    }
}

function formatDuration(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.round((seconds % 3600) / 60);
    if (hours === 0) return `${minutes} min`;
    if (hours >= 10 || minutes === 0) return `${hours} h`;
    return `${hours} h ${minutes} min`;
}

function playTimeTitle(index: number): string {
    const day = overview.value?.dailyActivity[index];
    if (day === undefined) return "";
    return t("senechal.core.Overview.day_title", { duration: formatDuration(day.playTime), sessions: day.sessions });
}

function formatDate(value: Date, includeYear: boolean): string {
    const parts = new Intl.DateTimeFormat(undefined, {
        day: "numeric",
        month: "short",
        year: includeYear ? "numeric" : undefined,
    }).formatToParts(value);
    const part = (type: Intl.DateTimeFormatPartTypes): string =>
        parts.find((datePart) => datePart.type === type)?.value ?? "";
    return [part("day"), part("month"), includeYear ? part("year") : undefined].filter(Boolean).join(" ");
}

function formatDay(value: string): string {
    return formatDate(new Date(`${value}T00:00:00`), false);
}

function formatDateTime(value: string | null): string {
    if (value === null) return t("senechal.core.Overview.never");
    const date = new Date(value);
    const time = new Intl.DateTimeFormat(undefined, {
        hour: "2-digit",
        minute: "2-digit",
    }).format(date);
    return `${formatDate(date, true)}, ${time}`;
}

onMounted(load);
</script>

<template>
    <section class="content-section">
        <div class="section-header">
            <div>
                <h1>{{ t("senechal.core.Overview.server_overview") }}</h1>
                <p>{{ t("senechal.core.Overview.local_server_usage_and_telemetry_health") }}</p>
            </div>
            <button class="add-button" :disabled="loading" @click="load">
                <font-awesome-icon icon="sync-alt" />
                {{ t("senechal.core.Overview.refresh") }}
            </button>
        </div>

        <div v-if="loading" class="status-message">{{ t("senechal.core.Overview.loading_server_statistics") }}</div>
        <div v-else-if="failed || overview === undefined" class="status-message error">
            {{ t("senechal.core.Overview.server_statistics_could_not_be_loaded") }}
        </div>

        <template v-else>
            <div v-if="!overview.telemetry.enabled" class="notice">
                {{ t("senechal.core.Overview.stats_collection_is_disabled_in_the") }}
            </div>

            <div class="stats-grid">
                <article class="stat-card">
                    <span class="stat-label">{{ t("senechal.core.Overview.users") }}</span>
                    <strong>{{ overview.totals.users }}</strong>
                    <small>{{
                        t("senechal.core.Overview.active_users", { count: overview.totals.activeUsers })
                    }}</small>
                </article>
                <article class="stat-card">
                    <span class="stat-label">{{ t("senechal.core.Overview.campaigns") }}</span>
                    <strong>{{ overview.totals.campaigns }}</strong>
                    <small>{{ t("senechal.core.Overview.memberships", { count: overview.totals.memberships }) }}</small>
                </article>
                <article class="stat-card">
                    <span class="stat-label">{{ t("senechal.core.Overview.new_users") }}</span>
                    <strong>{{ overview.activity.newUsers }}</strong>
                    <small>{{ t("senechal.core.Overview.last_30_days") }}</small>
                </article>
                <article class="stat-card">
                    <span class="stat-label">{{ t("senechal.core.Overview.new_campaigns") }}</span>
                    <strong>{{ overview.activity.newCampaigns }}</strong>
                    <small>{{ t("senechal.core.Overview.last_30_days") }}</small>
                </article>
                <article class="stat-card">
                    <span class="stat-label">{{ t("senechal.core.Overview.time_in_game") }}</span>
                    <strong>{{ formatDuration(overview.activity.playTime) }}</strong>
                    <small>
                        {{
                            t("senechal.core.Overview.sessions_average", {
                                sessions: overview.activity.sessions,
                                average: formatDuration(overview.activity.averageSession),
                            })
                        }}
                    </small>
                </article>
            </div>

            <div class="overview-panels">
                <div class="charts">
                    <article class="panel">
                        <div class="panel-heading">
                            <div>
                                <h2>{{ t("senechal.core.Overview.time_in_game") }}</h2>
                                <p>
                                    {{ t("senechal.core.Overview.last_14_days_a_session_ends") }}
                                </p>
                            </div>
                        </div>

                        <div v-if="maxPlayTime === 0" class="empty-activity">
                            {{ t("senechal.core.Overview.no_sessions_in_this_period") }}
                        </div>
                        <BarChart
                            v-else
                            :labels="dayLabels"
                            :series="[
                                {
                                    label: t('senechal.core.Overview.time_in_game'),
                                    color: colors.playTime,
                                    values: daily('playTime'),
                                },
                            ]"
                            :format-value="formatDuration"
                            duration
                            :day-title="playTimeTitle"
                        />
                    </article>

                    <article class="panel">
                        <div class="panel-heading">
                            <div>
                                <h2>{{ t("senechal.core.Overview.players_and_campaigns") }}</h2>
                                <p>{{ t("senechal.core.Overview.last_14_days_unique_players_that") }}</p>
                            </div>
                            <div class="legend">
                                <span
                                    ><i :style="{ backgroundColor: colors.players }"></i
                                    >{{ t("senechal.core.Overview.players") }}</span
                                >
                                <span
                                    ><i :style="{ backgroundColor: colors.campaigns }"></i
                                    >{{ t("senechal.core.Overview.campaigns") }}</span
                                >
                            </div>
                        </div>

                        <div v-if="maxUsage === 0" class="empty-activity">
                            {{ t("senechal.core.Overview.no_sessions_in_this_period") }}
                        </div>
                        <BarChart
                            v-else
                            :labels="dayLabels"
                            :series="[
                                { label: 'Players', color: colors.players, values: daily('connectedPlayers') },
                                { label: 'Campaigns', color: colors.campaigns, values: daily('activeCampaigns') },
                            ]"
                        />
                    </article>

                    <article class="panel">
                        <div class="panel-heading">
                            <div>
                                <h2>{{ t("senechal.core.Overview.growth") }}</h2>
                                <p>{{ t("senechal.core.Overview.last_14_days") }}</p>
                            </div>
                            <div class="legend">
                                <span
                                    ><i :style="{ backgroundColor: colors.newUsers }"></i
                                    >{{ t("senechal.core.Overview.new_users") }}</span
                                >
                                <span
                                    ><i :style="{ backgroundColor: colors.newCampaigns }"></i
                                    >{{ t("senechal.core.Overview.new_campaigns") }}</span
                                >
                            </div>
                        </div>

                        <div v-if="maxGrowth === 0" class="empty-activity">
                            {{ t("senechal.core.Overview.no_new_users_or_campaigns_in") }}
                        </div>
                        <BarChart
                            v-else
                            :labels="dayLabels"
                            :series="[
                                {
                                    label: t('senechal.core.Overview.new_users'),
                                    color: colors.newUsers,
                                    values: daily('newUsers'),
                                },
                                {
                                    label: t('senechal.core.Overview.new_campaigns'),
                                    color: colors.newCampaigns,
                                    values: daily('newCampaigns'),
                                },
                            ]"
                        />
                    </article>
                </div>

                <article class="panel telemetry-panel">
                    <h2>{{ t("senechal.core.Overview.telemetry") }}</h2>
                    <dl>
                        <div>
                            <dt>{{ t("senechal.core.Overview.collection") }}</dt>
                            <dd :class="{ enabled: overview.telemetry.enabled }">
                                {{
                                    overview.telemetry.enabled
                                        ? t("senechal.core.Overview.enabled")
                                        : t("senechal.core.Overview.disabled")
                                }}
                            </dd>
                        </div>
                        <div>
                            <dt>{{ t("senechal.core.Overview.export") }}</dt>
                            <dd :class="{ enabled: overview.telemetry.exportEnabled }">
                                {{
                                    overview.telemetry.exportEnabled
                                        ? t("senechal.core.Overview.enabled")
                                        : t("senechal.core.Overview.disabled")
                                }}
                            </dd>
                        </div>
                        <div>
                            <dt>{{ t("senechal.core.Overview.pending_events") }}</dt>
                            <dd>{{ overview.telemetry.pendingEvents }}</dd>
                        </div>
                        <div>
                            <dt>{{ t("senechal.core.Overview.exported_up_to") }}</dt>
                            <dd>{{ formatDateTime(overview.telemetry.lastExport) }}</dd>
                        </div>
                        <div>
                            <dt>{{ t("senechal.core.Overview.server_started") }}</dt>
                            <dd>{{ formatDateTime(overview.telemetry.serverStarted) }}</dd>
                        </div>
                    </dl>
                </article>
            </div>
        </template>
    </section>
</template>

<style scoped lang="scss">
.section-header {
    p {
        color: #ccc;
        margin: 0.4rem 0 0;
    }

    .add-button {
        gap: 0.6rem;

        &:disabled {
            cursor: wait;
            opacity: 0.6;
        }
    }
}

.status-message {
    padding: 3rem;
    text-align: center;
    color: #ccc;

    &.error {
        color: #ffa8bf;
    }
}

.notice {
    margin-bottom: 1rem;
    padding: 0.8rem 1rem;
    border: 1px solid rgba(255, 207, 112, 0.5);
    border-radius: 12px;
    background: rgba(255, 207, 112, 0.1);
    color: #ffcf70;
}

.stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: 1rem;
    margin-bottom: 1.5rem;
}

.stat-card,
.panel {
    background: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 168, 191, 0.25);
    border-radius: 12px;
}

.stat-card {
    display: flex;
    flex-direction: column;
    padding: 1.25rem;

    .stat-label {
        color: #ffa8bf;
        font-weight: bold;
    }

    strong {
        font-size: 2.2rem;
        line-height: 1.2;
        margin: 0.25rem 0;
    }

    small {
        color: #ccc;
    }
}

.overview-panels {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(15rem, 1fr);
    align-items: start;
    gap: 1rem;
}

.charts {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
}

.panel {
    padding: 1.25rem;

    h2 {
        margin: 0;
    }
}

.panel-heading {
    display: flex;
    justify-content: space-between;
    gap: 1rem;

    p {
        color: #ccc;
        margin: 0.25rem 0 0;
    }
}

.legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    font-size: 0.8rem;

    i {
        display: inline-block;
        width: 0.65rem;
        height: 0.65rem;
        border-radius: 2px;
        margin-right: 0.3rem;
    }
}

.empty-activity {
    color: #bbb;
    min-height: 9rem;
    display: grid;
    place-items: center;
}

.telemetry-panel dl {
    margin: 1rem 0 0;

    div {
        display: flex;
        justify-content: space-between;
        gap: 1rem;
        padding: 0.7rem 0;
        border-bottom: 1px dashed rgba(255, 255, 255, 0.25);
    }

    dt {
        color: #ccc;
    }

    dd {
        margin: 0;
        text-align: right;
        overflow-wrap: anywhere;

        &.enabled {
            color: #77d6c9;
        }
    }
}

@media (max-width: 1000px) {
    .overview-panels {
        grid-template-columns: 1fr;
    }
}

@media (max-width: 768px) {
    .panel-heading {
        flex-direction: column;
    }
}
</style>
