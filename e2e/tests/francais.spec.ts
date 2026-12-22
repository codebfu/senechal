import { expect, test } from "@playwright/test";

import { creerCampagne, creerCompte } from "./outils";

// Lot 6 : les textes de PlanarAlly restés en anglais sont traduits (tableau de bord, menu d'un token).
test("l'interface de PlanarAlly est en français", async ({ browser }) => {
    const mj = await creerCompte(browser, "mj");
    const { page } = mj;
    const { campagne } = await creerCampagne(mj);

    // Menu contextuel d'un token
    const taille = page.viewportSize()!;
    const x = Math.round(taille.width * 0.5);
    const y = Math.round(taille.height * 0.5);
    await page.locator("#tool-status-modes").click();
    await page.locator("#Draw-selector").click();
    await page.mouse.move(x - 30, y - 30);
    await page.mouse.down();
    await page.mouse.move(x + 30, y + 30, { steps: 5 });
    await page.mouse.up();
    await page.locator("#tool-status-modes").click();
    await page.locator("#Select-selector").click();
    await page.mouse.click(x, y);
    await page.mouse.click(x, y, { button: "right" });
    const menu = page.locator(".ContextMenu").filter({ visible: true });
    await expect(menu.getByText("Ouvrir les notes")).toBeVisible();
    await expect(menu.getByText("Déplacer")).toBeVisible();
    await expect(menu.getByText("Open notes")).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Tableau de bord
    await page.goto("/");
    await expect(page.getByText("MAÎTRE DU JEU", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText("NOUVELLE CAMPAGNE +", { exact: true })).toBeVisible();
    await expect(page.getByText(campagne).first()).toBeVisible();
    await expect(page.getByText("LANCER", { exact: true }).first()).toBeAttached();
    await expect(page.getByText("LOG OUT", { exact: true })).toHaveCount(0);
});
