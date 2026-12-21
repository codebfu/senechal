import { modOptions } from "@planarally/mod-api/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

// Mod standard : Vue partagé avec l'hôte, sortie en bibliothèque ES dans dist/.
export default defineConfig(({ command }) =>
    modOptions(command, {
        name: "senechalSrd2024",
        port: 5181,
        root: import.meta.dirname,
        vue,
    }),
);
