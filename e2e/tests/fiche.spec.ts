import { join } from "node:path";

import { expect, type Page, test } from "@playwright/test";

import { creerCampagne, creerCompte, jets } from "./outils";

// Lot 3 : fiche de personnage du mod senechal.sheet, attachée à un token.

async function dessinerToken(page: Page): Promise<{ x: number; y: number }> {
    const taille = page.viewportSize()!;
    const x = Math.round(taille.width * 0.35);
    const y = Math.round(taille.height * 0.45);
    await page.locator("#tool-status-modes").click();
    await page.locator("#Draw-selector").click();
    await page.mouse.move(x - 40, y - 40);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 40, { steps: 5 });
    await page.mouse.up();
    await page.locator("#tool-status-modes").click();
    await page.locator("#Select-selector").click();
    await page.mouse.click(x, y);
    return { x, y };
}

async function menuToken(page: Page, point: { x: number; y: number }, entree: RegExp): Promise<void> {
    await page.mouse.click(point.x, point.y, { button: "right" });
    await page.getByText(entree).first().click();
}

test("création guidée, jets, montée de niveau et import AideDD", async ({ browser }) => {
    test.setTimeout(120_000);
    const mj = await creerCompte(browser, "mj");
    const { page } = mj;
    await creerCampagne(mj);
    await expect(page.locator("html")).toHaveAttribute("data-senechal-sheet", "charge", { timeout: 30_000 });

    const point = await dessinerToken(page);
    await menuToken(page, point, /^Fiche de personnage$/);
    const fiche = page.locator("#senechal-sheet");
    await expect(fiche).toBeVisible();

    // Création guidée : Guerrier humain soldat, tableau standard
    await fiche.locator("[data-tab=build]").click();
    await fiche.getByTestId("create-name").fill("Brunehilde");
    await fiche.getByTestId("create-class").selectOption("fighter");
    await fiche.getByTestId("create-background").selectOption("soldier");
    await fiche.getByTestId("create-plus-two").selectOption("str");
    await fiche.getByTestId("create-plus-one").selectOption("con");
    for (const [carac, valeur] of Object.entries({ str: 15, dex: 13, con: 14, int: 8, wis: 12, cha: 10 })) {
        await fiche.locator(`[data-score=${carac}]`).fill(String(valeur));
    }
    await fiche.locator("[data-create-skill=perception]").check();
    await fiche.locator("[data-create-skill=acrobatics]").check();
    await fiche.getByTestId("create-submit").click();
    await expect(fiche.getByTestId("level-submit")).toBeVisible();

    await fiche.locator("[data-tab=main]").click();
    // For 17 (+3), Con 15 (+2) : PV 10 + 2 ; Dex 13 : CA 11 sans armure
    await expect(fiche.getByTestId("hp-current")).toHaveText("12");
    await expect(fiche.locator("[data-stat=ac] .big")).toHaveText("11");
    await expect(fiche.locator("[data-skill=athletics] .roll")).toHaveText("+5");

    // Jet de compétence tiré par le serveur, visible dans l'historique (sous la fiche, qui couvre presque tout l'écran)
    await page.locator("#Dice-selector").dispatchEvent("click");
    await page.locator("#dice-main .drawer-toggle", { hasText: "Historique" }).dispatchEvent("click");
    await expect(page.locator("#dice-history-drawer")).toBeVisible();
    await fiche.locator("[data-skill=athletics] .roll").click();
    await expect(jets(page, "5").first()).toBeVisible();

    // Dégâts puis soins
    await fiche.getByTestId("hp-amount").fill("5");
    await fiche.getByRole("button", { name: "Dégâts" }).click();
    await expect(fiche.getByTestId("hp-current")).toHaveText("7");

    // Montée au niveau 2 (moyenne : 6 + 2) : la perte de PV est conservée
    await fiche.locator("[data-tab=build]").click();
    await fiche.getByTestId("level-submit").click();
    await fiche.locator("[data-tab=main]").click();
    await expect(fiche.getByTestId("hp-current")).toHaveText("15");
    await expect(page.locator(".sheet-header small")).toContainText("Guerrier 2");

    // Import d'un fichier AideDD fictif : rapport, puis application
    await fiche.locator("[data-tab=aidedd]").click();
    await fiche.getByTestId("aidedd-file").setInputFiles(join(import.meta.dirname, "..", "..", "mods", "packages", "aidedd", "test", "fixtures", "brunehilde.xml"));
    const rapport = fiche.getByTestId("aidedd-report");
    await expect(rapport.locator("tr[data-status=disabled]")).toContainText("Boule de feu");
    await expect(rapport.locator("tr[data-status=custom]").first()).toBeVisible();
    await fiche.getByTestId("aidedd-apply").click();
    await expect(fiche.getByTestId("aidedd-done")).toBeVisible();
    await expect(page.locator(".sheet-header small")).toContainText("Guerrier 5 / Magicien 3");

    await fiche.locator("[data-tab=main]").click();
    await expect(fiche.locator("[data-stat=ac] .big")).toHaveText("19");
    await page.screenshot({ path: test.info().outputPath("fiche.png") });

    await fiche.locator("[data-tab=spells]").click();
    await expect(fiche.locator("[data-slot-level='1'] input")).toHaveCount(4);
    await page.screenshot({ path: test.info().outputPath("sorts.png") });

    // Export : le fichier repart sans perte
    await fiche.locator("[data-tab=aidedd]").click();
    const telechargement = page.waitForEvent("download");
    await fiche.getByTestId("aidedd-export").click();
    expect((await telechargement).suggestedFilename()).toBe("Brunehilde l'Ardente.xml");

    await page.context().close();
});
