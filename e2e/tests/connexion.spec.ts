import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

// Lot 1, C8 : après 5 échecs de connexion en 15 minutes, même le bon mot de passe est refusé.
// Le navigateur se présente avec une adresse fictive (plage de documentation 2001:db8::/32), transmise comme le
// ferait Apache : seule cette adresse est bloquée, pas la boucle locale utilisée par les autres tests.
test("la connexion est refusée après 5 échecs, avec un message en français", async ({ browser }) => {
    const hex = randomUUID().replaceAll("-", "");
    const context = await browser.newContext({
        extraHTTPHeaders: { "X-Forwarded-For": `2001:db8::${hex.slice(0, 4)}:${hex.slice(4, 8)}` },
    });
    const page = await context.newPage();
    const username = `connexion-${hex.slice(8, 16)}`;
    const password = `Mdp-${hex.slice(16)}`;
    expect((await page.request.post("/api/register", { data: { username, password } })).ok()).toBe(true);
    expect((await page.request.post("/api/logout")).ok()).toBe(true);

    await page.goto("/");
    await page.locator("#username").fill(username);

    async function seConnecter(motDePasse: string): Promise<number> {
        await page.locator("#password").fill(motDePasse);
        const reponse = page.waitForResponse("**/api/login");
        await page.getByRole("button", { name: "Connexion" }).click();
        return (await reponse).status();
    }

    for (let essai = 0; essai < 5; essai++) expect(await seConnecter("mauvais")).toBe(401);
    await expect(page.getByText("Nom d'utilisateur ou mot de passe incorrect").first()).toBeVisible();

    expect(await seConnecter(password)).toBe(429);
    await expect(page.getByText(/Trop de tentatives de connexion, réessayez dans 1\d minutes/)).toBeVisible();

    await context.close();
});
