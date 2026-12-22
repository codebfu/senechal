import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { creerCampagne, creerCompte, rejoindre } from "./outils";

// Lot 5 : la liste de contrôle du MJ. Contenu maison utilisé par une fiche, groupe et récompenses, rencontre,
// table aléatoire, journal public et secret, documents publics et privés, métamorphose, ambiance sonore.

async function dessinerToken(page: Page, x: number, y: number): Promise<void> {
    await page.locator("#tool-status-modes").click();
    await page.locator("#Draw-selector").click();
    await page.mouse.move(x - 30, y - 30);
    await page.mouse.down();
    await page.mouse.move(x + 30, y + 30, { steps: 5 });
    await page.mouse.up();
    await page.locator("#tool-status-modes").click();
    await page.locator("#Select-selector").click();
}

async function menuToken(page: Page, x: number, y: number, entree: string): Promise<void> {
    await page.mouse.click(x, y);
    await page.mouse.click(x, y, { button: "right" });
    const choix = page.getByText(entree, { exact: true }).first();
    const visible = await choix
        .waitFor({ state: "visible", timeout: 2000 })
        .then(() => true)
        .catch(() => false);
    if (!visible) {
        await page.mouse.click(x, y);
        await page.mouse.click(x, y, { button: "right" });
    }
    await choix.click();
}

// Opens a tool from the left menu (C9 buttons), unfolding the menu first if needed.
async function outil(page: Page, id: string): Promise<void> {
    const menu = page.locator("#menu");
    const largeur = async (): Promise<number> => (await menu.boundingBox())?.width ?? 0;
    if ((await largeur()) < 150) {
        await page.locator(".rm-toggler").hover();
        await page.locator("#rm-settings").click();
        // The menu slides in: wait for the end of the animation.
        await expect.poll(largeur).toBeGreaterThan(195);
    }
    await page.locator(`#menu-mod-senechal-${id}`).click();
}

async function fermer(page: Page): Promise<void> {
    await page.locator(".senechal-tool-modal .tool-close").click();
}

const FIXTURE = join(import.meta.dirname, "..", "..", "mods", "packages", "aidedd", "test", "fixtures", "ombre.xml");

test("liste de contrôle du MJ : contenu maison, groupe, rencontre, tables, journal, documents, formes, ambiance", async ({
    browser,
}) => {
    test.setTimeout(300_000);
    const mj = await creerCompte(browser, "mj");
    const alice = await creerCompte(browser, "alice");
    const bob = await creerCompte(browser, "bob");
    const { code } = await creerCampagne(mj);
    await rejoindre(alice, code);
    await rejoindre(bob, code);
    for (const participant of [mj, alice, bob]) {
        await expect(participant.page.locator("html")).toHaveAttribute("data-senechal-combat", "charge", {
            timeout: 30_000,
        });
    }
    const page = alice.page;
    const mjPage = mj.page;
    const taille = page.viewportSize()!;
    const ombre = { x: Math.round(taille.width * 0.5), y: Math.round(taille.height * 0.5) };

    // Alice : token et fiche importée d'AideDD
    await dessinerToken(page, ombre.x, ombre.y);
    await menuToken(page, ombre.x, ombre.y, "Fiche de personnage");
    const fiche = page.locator("#senechal-sheet");
    await fiche.locator("[data-tab=aidedd]").click();
    await fiche.getByTestId("aidedd-file").setInputFiles(FIXTURE);
    await fiche.getByTestId("aidedd-apply").click();
    await fiche.locator("[data-tab=main]").click();
    const ca = Number(await fiche.locator("[data-stat=ac] .big").innerText());
    await page.locator(".sheet-close").click();

    // Les outils du MJ n'apparaissent pas chez les joueurs
    await outil(page, "journal");
    await fermer(page);
    await expect(page.locator("#menu-mod-senechal-screen")).toHaveCount(0);

    // MJ : un don maison qui donne +1 à la CA
    await outil(mjPage, "content");
    const contenu = mjPage.locator("#senechal-content");
    await contenu.locator("[data-field=kind]").selectOption("feat");
    await contenu.locator("[data-action=create]").click();
    await contenu.locator("[data-field=name]").fill("Peau de pierre maison");
    await contenu.getByRole("button", { name: "Ajouter l'effet" }).click();
    await contenu.locator("[data-action=save]").click();
    await expect(contenu.locator("[data-entry='Peau de pierre maison']")).toBeVisible();
    await fermer(mjPage);

    // Alice reçoit le don dans sa fiche : la CA augmente
    await menuToken(page, ombre.x, ombre.y, "Fiche de personnage");
    await fiche.locator("[data-tab=build]").click();
    const choix = fiche.getByTestId("homebrew-choice");
    await expect(choix.locator("option", { hasText: "Peau de pierre maison" })).toHaveCount(1, { timeout: 20_000 });
    await choix.selectOption({ label: (await choix.locator("option", { hasText: "Peau de pierre maison" }).innerText()).trim() });
    await fiche.getByTestId("homebrew-give").click();
    await fiche.locator("[data-tab=main]").click();
    await expect(fiche.locator("[data-stat=ac] .big")).toHaveText(String(ca + 1));

    // Métamorphose : bannière, puis retour à la forme normale
    await fiche.locator("[data-field=shape-kind]").selectOption("polymorph");
    await fiche.locator("[data-field=shape-beast]").selectOption({ index: 1 });
    await fiche.locator("[data-action=take-shape]").click();
    await expect(fiche.getByTestId("shape-banner")).toContainText("Métamorphose");
    await fiche.locator("[data-action=leave-shape]").click();
    await expect(fiche.getByTestId("shape-banner")).toHaveCount(0);
    await page.locator(".sheet-close").click();

    // MJ : Ombre rejoint le groupe et reçoit des PX
    await menuToken(mjPage, ombre.x, ombre.y, "Ajouter au groupe");
    await outil(mjPage, "party");
    const groupe = mjPage.locator("#senechal-party");
    const ligne = groupe.locator("[data-member='Ombre']");
    const px = ligne.locator("[data-field=xp]");
    await expect(px).toBeVisible({ timeout: 20_000 });
    const avant = Number(await px.innerText());
    await groupe.getByTitle("Tout cocher").click();
    await groupe.locator("[data-field=reward-xp]").fill("300");
    await groupe.locator("[data-action=reward-xp]").click();
    await expect(px).toHaveText(String(avant + 300));
    const niveau = (await ligne.locator("td").nth(2).innerText()).trim();

    // Rencontre évaluée avec le niveau du groupe
    await outil(mjPage, "encounter");
    const rencontre = mjPage.locator("#senechal-encounter");
    await expect(rencontre).toContainText(`Niveaux du groupe : ${niveau}`);
    await rencontre.locator("[data-field=encounter-monster]").fill("gobelin");
    await rencontre.getByRole("button", { name: /Combattant gobelin/ }).first().click();
    await expect(rencontre.getByTestId("encounter-rating")).toContainText("50 PX");

    // Table aléatoire
    await outil(mjPage, "tables");
    const tables = mjPage.locator("#senechal-tables");
    await tables.locator("[data-action=new-table]").click();
    await tables.locator("[data-field=table-name]").fill("Rumeurs");
    await tables.locator("[data-field=table-lines]").fill("Un dragon dort sous la colline\nLe meunier cache un trésor");
    await tables.locator("[data-action=save-table]").click();
    await tables.locator("[data-field=table]").selectOption({ index: 1 });
    await tables.locator("[data-action=roll-table]").click();
    await expect(tables.getByTestId("table-result")).toContainText(/dragon|meunier/, { timeout: 20_000 });

    // Journal : une entrée publique, une secrète
    await outil(mjPage, "journal");
    const journalMj = mjPage.locator("#senechal-journal");
    await journalMj.locator("[data-field=calendar]").fill("3 Mirtul 1492");
    for (const [titre, secret] of [
        ["La mine perdue", false],
        ["Le traître", true],
    ] as const) {
        await journalMj.locator("[data-action=new-entry]").click();
        await journalMj.locator("[data-field=entry-title]").fill(titre);
        await journalMj.locator("[data-field=entry-text]").fill(`À propos de [[La mine perdue]].`);
        if (secret) await journalMj.locator("[data-field=entry-secret]").check();
        await journalMj.locator("[data-action=save-entry]").click();
        await journalMj.getByRole("button", { name: "Retour à la liste" }).click();
    }
    await outil(page, "journal");
    const journal = page.locator("#senechal-journal");
    await expect(journal.locator("[data-entry='La mine perdue']")).toBeVisible({ timeout: 20_000 });
    await expect(journal.getByTestId("journal-calendar")).toContainText("3 Mirtul 1492");
    await expect(journal.locator("[data-entry='Le traître']")).toHaveCount(0);
    await fermer(page);

    // Documents : un pour tout le monde, un pour Ombre seulement
    await outil(mjPage, "documents");
    const documentsMj = mjPage.locator("#senechal-documents");
    for (const [titre, destinataire] of [
        ["Avis de recherche", "Tout le monde"],
        ["Lettre scellée", "Ombre"],
    ] as const) {
        await documentsMj.locator("[data-field=document-title]").fill(titre);
        await documentsMj.locator("[data-field=document-to]").selectOption({ label: destinataire });
        await documentsMj.locator("[data-field=document-text]").fill(`Texte : ${titre}`);
        await documentsMj.locator("[data-action=send-document]").click();
        await expect(documentsMj.locator(`[data-document='${titre}']`)).toBeVisible();
    }
    await outil(page, "documents");
    await expect(page.locator("#senechal-documents [data-document='Lettre scellée']")).toBeVisible({ timeout: 20_000 });
    await expect(page.locator("#senechal-documents [data-document='Avis de recherche']")).toBeVisible();
    await fermer(page);
    await outil(bob.page, "documents");
    await expect(bob.page.locator("#senechal-documents [data-document='Avis de recherche']")).toBeVisible({
        timeout: 20_000,
    });
    await expect(bob.page.locator("#senechal-documents [data-document='Lettre scellée']")).toHaveCount(0);
    await fermer(bob.page);

    // Ambiance : le MJ lance une piste, les joueurs la voient en cours
    await outil(mjPage, "ambience");
    const ambiance = mjPage.locator("#senechal-ambience");
    await ambiance.getByPlaceholder("Nom (Taverne, Combat…)").fill("Taverne");
    await ambiance.getByPlaceholder("Adresse du fichier").fill("/static/assets/taverne.ogg");
    await ambiance.getByRole("button", { name: "Ajouter" }).click();
    await ambiance.locator("[data-track='Taverne'] [data-action=play]").click();
    await outil(page, "ambience");
    await expect(page.locator("#senechal-ambience").getByTestId("now-playing")).toContainText("Taverne", {
        timeout: 20_000,
    });
});
