import { defineConfig, devices } from "@playwright/test";

const BASE_URL = process.env.SENECHAL_URL ?? "http://localhost:8000";

// Le serveur doit avoir été préparé avec scripts/prepare-dev.sh (client et mods construits).
// Un serveur déjà lancé est réutilisé (c'est le cas en CI) ; sinon Playwright le démarre.
export default defineConfig({
    testDir: "./tests",
    fullyParallel: false,
    // Chaque fichier ouvre 2 ou 3 navigateurs (dés 3D en WebGL) face à un seul serveur : peu de fichiers à la fois
    workers: 4,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
    use: {
        baseURL: BASE_URL,
        trace: "retain-on-failure",
    },
    projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
    webServer: {
        command: "uv run planarally.py",
        cwd: "../server",
        url: BASE_URL,
        reuseExistingServer: true,
        timeout: 120_000,
    },
});
