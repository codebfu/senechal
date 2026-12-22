import { join } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { creerCampagne, creerCompte, rejoindre, surTelephone, urlPartie } from "./outils";

// Lot 4 : un combat scénarisé de bout en bout. Le MJ lie un token à une créature du SRD, l'initiative est lancée
// (le joueur lance la sienne), le gobelin attaque, les dégâts déclenchent un jet de concentration, une sauvegarde
// est demandée (réponse depuis le téléphone) avec un état temporaire, puis le personnage tombe à 0 PV et fait
// son jet contre la mort au début de son tour.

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
    // A click right after a modal closes can get lost: open the menu again if needed.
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

// The initiative dialog opens when a token is added or the fight starts, and covers the map.
async function fermerInitiative(page: Page): Promise<void> {
    const fermer = page.locator(".initiative-modal .header-close");
    const ouvert = await fermer
        .waitFor({ state: "visible", timeout: 2000 })
        .then(() => true)
        .catch(() => false);
    if (ouvert) await fermer.click();
}

const FIXTURE = join(import.meta.dirname, "..", "..", "mods", "packages", "aidedd", "test", "fixtures", "ombre.xml");

test("un combat complet : initiative, attaque, concentration, sauvegarde, état, jet contre la mort", async ({
    browser,
}) => {
    test.setTimeout(240_000);
    const mj = await creerCompte(browser, "mj");
    const alice = await creerCompte(browser, "alice");
    const { campagne, code } = await creerCampagne(mj);
    await rejoindre(alice, code);

    const page = alice.page;
    await expect(page.locator("html")).toHaveAttribute("data-senechal-combat", "charge", { timeout: 30_000 });
    await expect(mj.page.locator("html")).toHaveAttribute("data-senechal-combat", "charge", { timeout: 30_000 });
    const taille = page.viewportSize()!;
    const ombre = { x: Math.round(taille.width * 0.35), y: Math.round(taille.height * 0.45) };
    const gobelin = { x: Math.round(taille.width * 0.6), y: Math.round(taille.height * 0.45) };

    // Alice : token, fiche importée d'AideDD et un sort de concentration en cours
    await dessinerToken(page, ombre.x, ombre.y);
    await menuToken(page, ombre.x, ombre.y, "Fiche de personnage");
    const fiche = page.locator("#senechal-sheet");
    await fiche.locator("[data-tab=aidedd]").click();
    await fiche.getByTestId("aidedd-file").setInputFiles(FIXTURE);
    await fiche.getByTestId("aidedd-apply").click();
    await fiche.locator("[data-tab=effects]").click();
    await fiche.getByTestId("effect-name").fill("Bénédiction");
    await fiche.getByLabel("concentration").check();
    await fiche.getByRole("button", { name: "Effet actif" }).click();
    await fiche.locator("[data-tab=main]").click();
    const pvAlice = fiche.getByTestId("hp-current");
    const pvMax = Number(await pvAlice.innerText());
    await page.locator(".sheet-close").click();

    // MJ : token du gobelin lié au SRD, les deux tokens dans l'initiative
    const mjPage = mj.page;
    await dessinerToken(mjPage, gobelin.x, gobelin.y);
    await menuToken(mjPage, gobelin.x, gobelin.y, "Lier à une créature du SRD…");
    const invite = mjPage.locator(".modal-body input[type=text]").last();
    await invite.fill("Combattant gobelin");
    await invite.press("Enter");
    await expect(invite).toBeHidden();
    await menuToken(mjPage, gobelin.x, gobelin.y, "Ajouter à l'initiative");
    await fermerInitiative(mjPage);
    await menuToken(mjPage, ombre.x, ombre.y, "Ajouter à l'initiative");
    await fermerInitiative(mjPage);
    await menuToken(mjPage, gobelin.x, gobelin.y, "Panneau de combat");

    const panneau = mjPage.locator("#senechal-combat");
    const ligneOmbre = panneau.locator("[data-combatant='Ombre']");
    const ligneGobelin = panneau.locator("[data-combatant='Combattant gobelin']");
    await expect(ligneOmbre.locator("[data-field=hp]")).toHaveText(String(pvMax), { timeout: 20_000 });
    await expect(ligneGobelin.locator("[data-field=ac]")).toHaveText("15");
    await expect(ligneGobelin.locator("[data-field=hp]")).toHaveText("10");

    // Initiative : le MJ lance pour le gobelin, Alice lance la sienne quand le MJ la demande
    await panneau.locator("[data-action=roll-initiative]").click();
    const invitation = page.locator("#senechal-roll-prompt");
    await invitation.locator("[data-request=roll]").getByRole("button", { name: "Lancer" }).click();
    await expect(ligneOmbre.locator("td").nth(1)).not.toHaveText("—", { timeout: 20_000 });
    await expect(ligneGobelin.locator("td").nth(1)).not.toHaveText("—");
    await panneau.locator("[data-action=toggle-initiative]").click();
    await fermerInitiative(mjPage);
    await fermerInitiative(page);

    // Le gobelin attaque Ombre jusqu'à toucher ; le MJ applique les dégâts
    await ligneGobelin.getByRole("button", { name: /Combattant gobelin/ }).click();
    await ligneOmbre.locator("[data-field=target]").check();
    const attaques = panneau.locator("[data-section=attacks]");
    for (let essai = 0; essai < 20; essai++) {
        await panneau.locator("[data-attack]").first().click();
        await expect(attaques.locator(".line")).toHaveCount(Math.min(essai + 1, 20), { timeout: 15_000 });
        const premiere = attaques.locator(".line").first();
        if ((await premiere.getAttribute("data-hit")) === "true") {
            await expect(premiere.locator("[data-action=apply-damage]")).toBeVisible({ timeout: 15_000 });
            break;
        }
    }
    const touche = attaques.locator(".line[data-hit=true]").first();
    await touche.locator("[data-action=apply-damage]").click();
    await expect(ligneOmbre.locator("[data-field=hp]")).not.toHaveText(String(pvMax));
    const apresAttaque = Number(await ligneOmbre.locator("[data-field=hp]").innerText());
    expect(apresAttaque).toBeLessThan(pvMax);

    // La concentration est demandée à Alice, et sa fiche suit les dégâts
    await invitation.locator("[data-request=concentration]").getByRole("button", { name: "Lancer" }).click();
    const journal = panneau.locator("[data-section=log]");
    await expect(journal).toContainText("Concentration, ", { timeout: 20_000 });
    await fermerInitiative(page);
    await menuToken(page, ombre.x, ombre.y, "Fiche de personnage");
    await expect(fiche.getByTestId("hp-current")).toHaveText(String(apresAttaque));
    await page.locator(".sheet-close").click();

    // Sauvegarde de Dextérité DD 40 : échec certain, Ombre est à terre pour 1 round ; réponse depuis le téléphone
    const telephone = await surTelephone(browser, alice);
    const tel = telephone.page;
    await tel.goto(urlPartie(mj, campagne));
    await tel.locator("#senechal-phone-token").selectOption({ index: 1 });
    const carte = tel.locator("#senechal-phone-sheet");
    await expect(carte.getByTestId("phone-character")).toHaveText("Ombre");

    await panneau.getByText("État si la sauvegarde échoue").locator("select").selectOption("prone");
    await panneau.locator("[data-section=actor] input[placeholder=rounds]").fill("1");
    await panneau.locator("details.manual summary").click();
    await panneau.locator("[data-field=manual-dc]").fill("40");
    await panneau.locator("[data-action=ask-save]").click();
    await carte.getByTestId("phone-requests").locator("[data-request=save]").getByRole("button").click();
    await expect(ligneOmbre.locator("[data-condition=prone]")).toBeVisible({ timeout: 20_000 });
    await expect(journal).toContainText("Sauvegarde, échec");

    // Ombre tombe à 0 PV ; au début de son tour, le jet contre la mort est demandé
    const restants = await ligneOmbre.locator("[data-field=hp]").innerText();
    await ligneOmbre.locator("[data-field=amount]").fill(restants);
    await ligneOmbre.locator("[data-action=damage]").click();
    await expect(ligneOmbre.locator("[data-field=hp]")).toHaveText("0");
    await expect(ligneOmbre.locator("[data-field=concentration]")).toHaveCount(0);
    // Le jet est demandé quand son tour commence : on passe au moins un tour.
    for (let tour = 0; tour < 3; tour++) {
        await panneau.locator("[data-action=next-turn]").click();
        await mjPage.waitForTimeout(500);
        if ((await ligneOmbre.getAttribute("class"))?.includes("active") === true) break;
    }
    await expect(ligneOmbre).toHaveClass(/active/);
    await invitation.locator("[data-request=death]").getByRole("button", { name: "Lancer" }).click();
    await expect(journal).toContainText("jet contre la mort", { timeout: 20_000 });

    // Fin du tour d'Ombre : l'état « à terre » d'un round prend fin
    await panneau.locator("[data-action=next-turn]").click();
    await expect(ligneOmbre.locator("[data-condition=prone]")).toHaveCount(0, { timeout: 20_000 });
    await mjPage.screenshot({ path: test.info().outputPath("combat.png") });

    for (const participant of [mj, alice, telephone]) await participant.page.context().close();
});
