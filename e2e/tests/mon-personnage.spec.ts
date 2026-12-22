import { expect, type Page, test } from "@playwright/test";

import { creerCampagne, creerCompte, rejoindre, surTelephone, urlPartie } from "./outils";

// C11 : chaque joueur crée lui-même son personnage, puis le pose sur la carte.

async function modCharge(page: Page): Promise<void> {
    await expect(page.locator("html")).toHaveAttribute("data-senechal-sheet", "charge", { timeout: 30_000 });
}

// Appelé sur une partie qui vient d'être chargée : le menu est replié
async function ouvrirMenu(page: Page): Promise<void> {
    await page.locator(".rm-toggler").hover();
    await page.locator("#rm-settings").click();
}

test("un joueur crée son personnage sans le MJ, puis le pose sur la carte", async ({ browser }) => {
    test.setTimeout(150_000);
    const mj = await creerCompte(browser, "mj");
    const alice = await creerCompte(browser, "alice");
    const bruno = await creerCompte(browser, "bruno");
    const { campagne, code } = await creerCampagne(mj);
    await rejoindre(alice, code);
    await rejoindre(bruno, code);
    const { page } = alice;
    for (const participant of [mj, alice, bruno]) {
        await modCharge(participant.page);
        await ouvrirMenu(participant.page);
        await participant.page.getByRole("button", { name: "Personnages", exact: true }).click();
    }
    const bouton = page.locator("#menu-mod-senechal-character");
    await expect(mj.page.locator("#menu-mod-senechal-journal")).toBeVisible();
    await expect(mj.page.locator("#menu-mod-senechal-character")).toHaveCount(0);

    // Un double clic ne crée qu'un personnage ; la création guidée s'ouvre directement
    await bouton.dblclick();
    const fiche = page.locator("#senechal-sheet");
    await fiche.getByTestId("create-name").fill("Brunehilde");
    await fiche.getByTestId("create-plus-two").selectOption("str");
    await fiche.getByTestId("create-plus-one").selectOption("con");
    await fiche.locator("[data-create-skill=perception]").check();
    await fiche.locator("[data-create-skill=acrobatics]").check();
    await page.screenshot({ path: test.info().outputPath("creation.png") });
    await fiche.getByTestId("create-submit").click();
    await expect(fiche.getByTestId("level-submit")).toBeVisible();

    // Le joueur et le MJ voient le personnage, sous le nom de la fiche ; l'autre joueur ne le voit pas
    for (const participant of [alice, mj]) {
        const personnage = participant.page.locator(".character");
        await expect(personnage).toHaveCount(1);
        await expect(personnage).toContainText("Brunehilde");
    }
    await expect(bruno.page.locator(".character")).toHaveCount(0);

    // Le téléphone affiche la fiche avant même que le token soit posé
    const telephone = await surTelephone(browser, alice);
    await telephone.page.goto(urlPartie(mj, campagne));
    await telephone.page.locator("#senechal-phone-token").selectOption({ index: 1 });
    await expect(telephone.page.getByTestId("phone-character")).toHaveText("Brunehilde");
    await telephone.page.context().close();

    // Après rechargement, le bouton rouvre la même fiche
    await page.reload();
    await modCharge(page);
    await ouvrirMenu(page);
    await bouton.click();
    await expect(page.locator(".sheet-header")).toContainText("Brunehilde");
    await expect(page.locator(".sheet-header small")).toContainText("Guerrier 1");
    await page.locator(".sheet-close").click();

    // Le joueur glisse son personnage sur la carte ; il ne peut pas le supprimer
    await page.getByRole("button", { name: "Personnages", exact: true }).click();
    const personnage = page.locator(".character");
    await expect(personnage.locator(".location")).toHaveText("Pas encore sur la carte");
    await personnage.locator("button.actions").click();
    const menu = page.locator(".ContextMenu:visible");
    await expect(menu).toContainText("Fiche de personnage");
    await expect(menu).not.toContainText("Supprimer");
    await page.keyboard.press("Escape");
    await page.mouse.click(700, 100);
    const taille = page.viewportSize()!;
    await personnage.dragTo(page.locator("#board"), {
        targetPosition: { x: Math.round(taille.width / 2), y: Math.round(taille.height / 2) },
    });
    await expect(personnage.locator(".location")).toHaveCount(0);
    await expect(mj.page.locator(".character .location")).toHaveCount(0);
    await expect(personnage).not.toHaveClass(/draggable/);
    await page.waitForTimeout(500);
    await page.screenshot({ path: test.info().outputPath("pose.png") });
    await mj.page.screenshot({ path: test.info().outputPath("pose-mj.png") });

    // Un deuxième joueur a son propre personnage
    await bruno.page.locator("#menu-mod-senechal-character").click();
    await expect(bruno.page.locator("#senechal-sheet").getByTestId("create-name")).toBeVisible();
    await expect(bruno.page.locator(".character")).toHaveCount(1);
    await expect(mj.page.locator(".character")).toHaveCount(2);
    await expect(personnage).toHaveCount(1);

    for (const participant of [mj, alice, bruno]) await participant.page.context().close();
});

test("le MJ crée un personnage depuis le menu, puis pose un jeton et en fait un personnage", async ({ browser }) => {
    test.setTimeout(120_000);
    const mj = await creerCompte(browser, "mj");
    const alice = await creerCompte(browser, "alice");
    const { code } = await creerCampagne(mj);
    await rejoindre(alice, code);
    const { page } = mj;
    await modCharge(page);
    await ouvrirMenu(page);
    await expect(alice.page.locator("#menu-mod-senechal-new-character")).toHaveCount(0);

    // « Nouveau personnage » ouvre la création guidée ; le token prend le nom de la fiche
    await page.locator("#menu-mod-senechal-new-character").click();
    const fiche = page.locator("#senechal-sheet");
    await fiche.getByTestId("create-name").fill("Gorbash");
    await fiche.getByTestId("create-plus-two").selectOption("str");
    await fiche.getByTestId("create-plus-one").selectOption("con");
    await fiche.locator("[data-create-skill=perception]").check();
    await fiche.locator("[data-create-skill=acrobatics]").check();
    await fiche.getByTestId("create-submit").click();
    await expect(fiche.getByTestId("level-submit")).toBeVisible();
    await page.locator(".sheet-close").click();
    await page.getByRole("button", { name: "Personnages", exact: true }).click();
    const personnage = page.locator(".character");
    await expect(personnage).toHaveCount(1);
    await expect(personnage).toContainText("Gorbash");
    await expect(personnage.locator(".location")).toHaveText("Pas encore sur la carte");
    // Seul le MJ le voit tant qu'il ne l'a pas confié à un joueur
    await expect(alice.page.locator(".character")).toHaveCount(0);

    // Le MJ le pose sur la carte
    await page.mouse.click(700, 100);
    await personnage.dragTo(page.locator("#board"), { targetPosition: { x: 640, y: 360 } });
    await expect(personnage.locator(".location")).toHaveCount(0);

    // Une image glissée sur la carte devient un jeton, puis un personnage
    await page.evaluate(async () => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 64;
        const context = canvas.getContext("2d")!;
        context.fillStyle = "red";
        context.fillRect(0, 0, 64, 64);
        const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), "image/png"));
        const transfer = new DataTransfer();
        transfer.items.add(new File([blob], "gobelin.png", { type: "image/png" }));
        const layers = document.querySelector("#layers")!;
        for (const type of ["dragenter", "dragover", "drop"])
            layers.dispatchEvent(
                new DragEvent(type, { dataTransfer: transfer, clientX: 900, clientY: 300, bubbles: true }),
            );
    });
    await page.waitForTimeout(1000);
    await page.mouse.click(910, 310, { button: "right" });
    await page.locator(".ContextMenu:visible").getByText("Créer un personnage", { exact: true }).click();
    await expect(personnage).toHaveCount(2);

    for (const participant of [mj, alice]) await participant.page.context().close();
});
