import { expect, test } from "@playwright/test";

// Vérifie toute la chaîne des mods : le serveur découvre le mod de test dans mods/,
// le client le télécharge à l'ouverture d'une partie et appelle son initGame.
test("le mod de test se charge dans une partie", async ({ page }) => {
    const suffix = Date.now().toString(36);
    const username = `e2e-${suffix}`;
    const password = `Mdp-${suffix}-${Math.random().toString(36).slice(2)}`;
    const room = `campagne-${suffix}`;

    // page.request partage les cookies du navigateur : la session ouverte ici sert à la partie.
    expect((await page.request.post("/api/register", { data: { username, password } })).ok()).toBe(true);
    expect((await page.request.post("/api/login", { data: { username, password } })).ok()).toBe(true);
    expect((await page.request.post("/api/rooms", { data: { name: room, logo: -1 } })).ok()).toBe(true);

    const messages: string[] = [];
    page.on("console", (message) => messages.push(message.text()));

    await page.goto(`/game/${encodeURIComponent(username)}/${encodeURIComponent(room)}`);

    await expect(page.locator("html")).toHaveAttribute("data-senechal-bonjour", "charge", { timeout: 30_000 });
    expect(messages).toContain("[senechal.bonjour] mod chargé");
});
