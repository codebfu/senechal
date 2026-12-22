<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import { socket } from "./socket";

// Sénéchal (C12): translated texts
const { t } = useI18n();

interface User {
    name: string;
    email: string;
    lastLogin: string;
}

const users = ref<User[]>([]);
const filter = ref("");

onMounted(async () => {
    const data = (await socket.emitWithAck("Users.List")) as User[];
    users.value = data.sort((a, b) => a.name.localeCompare(b.name));
});

const filteredUsers = computed(() => {
    const filterV = filter.value.toLowerCase();
    return users.value.filter(
        (u) => u.name.toLowerCase().includes(filterV) || u.email?.toLowerCase().includes(filterV),
    );
});

async function reset(name: string): Promise<void> {
    const ok = window.confirm(`Are you sure you want to reset ${name}'s password?`);
    if (ok) {
        const newPw = (await socket.emitWithAck("Users.Reset", name)) as string | false;
        if (newPw !== false) {
            await navigator.clipboard.writeText(newPw);
            window.alert(
                `New password is: ${newPw}\nMake sure that the user changes it manually\nIt has been copied to your clipboard`,
            );
        } else {
            window.alert(t("senechal.core.Users.password_reset_failed"));
        }
    }
}

async function remove(name: string): Promise<void> {
    const check = window.prompt(`To confirm user "${name}" removal repeat the username below:`);
    if (check === name) {
        const success = (await socket.emitWithAck("Users.Remove", name)) as boolean;
        if (success) {
            window.alert(t("senechal.core.Users.account_removed"));
            users.value = users.value.filter((u) => u.name !== name);
        } else {
            window.alert(t("senechal.core.Users.account_removal_failed"));
        }
    }
}

async function addUser(): Promise<void> {
    const name = window.prompt(t("senechal.core.Users.enter_the_username_of_the_new"));
    if (name === null || name.length === 0) {
        window.alert("Username cannot be empty");
    } else if (users.value.some((u) => u.name.toLowerCase() === name.toLowerCase())) {
        window.alert(t("senechal.core.Users.a_user_with_this_name_already"));
    } else {
        const newPw = (await socket.emitWithAck("Users.Add", name)) as string | false;
        if (newPw !== false) {
            await navigator.clipboard.writeText(newPw);
            window.alert(
                `New password is: ${newPw}\nMake sure that the user changes it manually\nIt has been copied to your clipboard`,
            );
        } else {
            window.alert(t("senechal.core.Users.user_creation_failed"));
        }
    }
}
</script>

<template>
    <section>
        <div id="users">
            <div id="users-header">
                <div class="username">{{ t("senechal.core.Users.name") }}</div>
                <div>{{ t("senechal.core.Users.email") }}</div>
                <div>{{ t("senechal.core.Users.last_login") }}</div>
                <div>{{ t("senechal.core.Users.reset_password") }}</div>
                <div>{{ t("senechal.core.Users.remove_user") }}</div>

                <input
                    v-model="filter"
                    class="filter fullWidth"
                    type="text"
                    autocomplete="off"
                    :placeholder="t('senechal.core.Users.filter_name_or_email')"
                />
            </div>

            <div id="users-list">
                <template v-for="user in filteredUsers" :key="user.name">
                    <div class="username">{{ user.name }}</div>
                    <div>{{ user.email }}</div>
                    <div>{{ user.lastLogin }}</div>
                    <div class="pointer" @click="reset(user.name)">{{ t("senechal.core.Users.reset") }}</div>
                    <div class="pointer" @click="remove(user.name)">{{ t("senechal.core.Users.remove") }}</div>
                </template>
                <template v-if="filteredUsers.length === 0">
                    <div class="fullWidth">{{ t("senechal.core.Users.no_users_match_the_current_filter") }}</div>
                </template>
            </div>

            <div id="action-bar">
                <div>Total: {{ users.length }}</div>
                <button @click="addUser">{{ t("senechal.core.Users.add_user") }}</button>
            </div>
        </div>
    </section>
</template>

<style scoped lang="scss">
.pointer:hover {
    cursor: pointer;
}

#users-header,
#users-list {
    display: grid;
    grid-template-columns: 1fr 1fr 150px 150px 150px;
    flex-direction: column;

    > div {
        padding-top: 10px;
        padding-bottom: 10px;
        border-bottom: dashed 1px;
    }

    .filter {
        padding: 10px;
        margin-top: 10px;
        margin-bottom: 10px;
    }

    .username {
        padding-left: 50px;
        text-align: left;
    }

    .fullWidth {
        grid-column: 1 / 6;
    }
}

#action-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px;
    margin-top: 1rem;
    border-top: solid 2px;

    font-size: 1.2rem;

    button {
        padding: 0.75rem 1rem;
        background-color: rgba(77, 0, 21);
        color: white;
        border: none;
        border-radius: 0.5rem;
        font-size: inherit;

        &:hover {
            background-color: rgba(219, 0, 59);
            cursor: pointer;
        }
    }
}

#users-header {
    font-weight: bold;
    border-bottom: solid 2px;
}

#users-list {
    max-height: calc(100vh - 23rem);
    overflow-y: auto;
}
</style>
