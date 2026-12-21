import { expect, test } from "@playwright/test";

import { creerCampagne, creerCompte } from "./outils";

// Le mod senechal.srd-2024 charge le SRD 5.2.1 en français dans le compendium de la partie.
test("le compendium du SRD est consultable en français", async ({ browser }) => {
    const mj = await creerCompte(browser, "mj");
    const { page } = mj;
    await creerCampagne(mj);
    await expect(page.locator("html")).toHaveAttribute("data-senechal-srd", "charge", { timeout: 30_000 });

    await page.locator(".rm-toggler").hover();
    await page.locator("#rm-settings").click();
    await page.locator("#menu .menu-accordion", { hasText: "Compendium" }).click();
    await expect(page.locator("#compendium")).toBeVisible();

    await expect(page.locator("#compendium input[type=search]")).toHaveAttribute("placeholder", "Rechercher dans le compendium");
    await page.locator("#compendium input[type=search]").fill("Boule de feu");
    await page.locator("#compendium-list button", { hasText: "Boule de feu" }).first().click();
    const detail = page.locator("#compendium-detail");
    await expect(detail).toContainText("Évocation du 3e niveau");
    await expect(detail).toContainText("45 m");

    // Les liens internes ouvrent la règle citée
    await page.locator("#compendium input[type=search]").fill("Barbare");
    await page.locator("#compendium-list button", { hasText: /^Barbare/ }).first().click();
    await detail.getByRole("link", { name: "Rage", exact: true }).click();
    await expect(page.locator("body")).toContainText("Dégâts de Rage");

    // Profil de créature avec son tableau de caractéristiques
    await page.locator("#compendium input[type=search]").fill("Aboleth");
    await page.locator("#compendium-list button", { hasText: "Aboleth" }).first().click();
    await expect(detail.locator("table")).toContainText("For");
    await expect(detail).toContainText("Actions légendaires");

    await page.context().close();
});
