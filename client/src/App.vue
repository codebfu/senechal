<script setup lang="ts">
import { computed } from "vue";

import { baseAdjust } from "./core/http";
import { coreStore } from "./store/core";

const loading = computed(() => coreStore.state.loading);
</script>

<template>
    <div id="app">
        <div v-show="loading" id="loading">
            <!-- Sénéchal (C13) -->
            <img :src="baseAdjust('/static/img/senechal/blason.svg')" alt="" />
        </div>
        <router-view v-slot="{ Component }">
            <component :is="Component" />
        </router-view>
    </div>
</template>

<style lang="scss">
@import "vue-toastification/dist/index.css";
@font-face {
    font-family: "Open Sans";
    src:
        local("OpenSans"),
        url("./core/fonts/OpenSans-Regular.ttf") format("truetype");
}

* {
    box-sizing: border-box;
}

@media (width: 2560px) and (height: 2560px) {
    html {
        font-size: calc(100% * 4 / 3);

        * {
            font-size: 1em;
        }
    }
}

@media (max-device-width: 1024px) {
    html {
        font-size: calc(100% * 2 / 3);

        * {
            font-size: 1em;
        }
    }
}

body {
    overscroll-behavior: contain;
}

html,
body,
#app {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 100%;
    min-height: 100%;
    font-family: "Open Sans", sans-serif;

    display: flex;
    background-repeat: repeat;
    background-attachment: fixed;

    #loading {
        position: absolute;
        left: 0;
        right: 0;
        top: 0;
        bottom: 0;
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 1;

        > img {
            height: 20vh;
            animation: loading-pulse 1.6s ease-in-out infinite alternate;
        }
    }

    svg {
        cursor: pointer;
    }
}

@keyframes loading-pulse {
    from {
        opacity: 0.35;
        transform: scale(0.94);
    }
}

// don't move these inside the above or it will have higher specificity
a,
a:visited,
a:hover,
a:active {
    color: inherit;
}
</style>
