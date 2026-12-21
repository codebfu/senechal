import { modOptions } from "@planarally/mod-api/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

// Configuration standard d'un mod PlanarAlly : Vue partagé avec l'hôte, sortie en bibliothèque ES dans dist/.
export default defineConfig(({ command }) =>
    modOptions(command, {
        name: "senechalBonjour",
        port: 5180,
        root: import.meta.dirname,
        vue,
    }),
);
