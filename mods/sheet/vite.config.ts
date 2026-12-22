import { modOptions } from "@planarally/mod-api/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig, mergeConfig } from "vite";

import { darkTheme } from "../../client/theme/sombre";

// Mod standard : Vue partagé avec l'hôte, sortie en bibliothèque ES dans dist/.
export default defineConfig(({ command }) =>
    mergeConfig(
        modOptions(command, {
            name: "senechalSheet",
            port: 5182,
            root: import.meta.dirname,
            vue,
        }),
        // Même thème sombre que le client
        { css: { postcss: { plugins: [darkTheme] } } },
    ),
);
