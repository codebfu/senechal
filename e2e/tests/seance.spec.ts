import { expect, test, type Page } from "@playwright/test";

import { type Participant, creerCampagne, creerCompte, rejoindre, surTelephone, urlPartie } from "./outils";

// Lot 6 : une séance complète, MJ + 4 joueurs + un téléphone. Chaque joueur crée son personnage, le MJ forme
// le groupe, partage journal et document, lance un combat (initiative de tous, sauvegarde demandée à tous, une
// réponse depuis le téléphone) et distribue les PX de fin de séance.

async function dessinerToken(page: Page, x: number, y: number): Promise<void> {
    await page.locator("#tool-status-modes").click();
    await page.locator("#Draw-selector").click();
    await page.mouse.move(x - 25, y - 25);
    await page.mouse.down();
    await page.mouse.move(x + 25, y + 25, { steps: 5 });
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

async function fermerInitiative(page: Page): Promise<void> {
    const fermer = page.locator(".initiative-modal .header-close");
    const ouvert = await fermer
        .waitFor({ state: "visible", timeout: 2000 })
        .then(() => true)
        .catch(() => false);
    if (ouvert) await fermer.click({ timeout: 5000 }).catch(() => undefined);
}

async function outil(page: Page, id: string): Promise<void> {
    const menu = page.locator("#menu");
    const largeur = async (): Promise<number> => (await menu.boundingBox())?.width ?? 0;
    if ((await largeur()) < 150) {
        await page.locator(".rm-toggler").hover();
        await page.locator("#rm-settings").click();
        await expect.poll(largeur).toBeGreaterThan(195);
    }
    await page.locator(`#menu-mod-senechal-${id}`).click();
}

async function fermerOutil(page: Page): Promise<void> {
    await page.locator(".senechal-tool-modal .tool-close").click();
}

// Guided creation: a level 1 fighter with the standard array.
async function creerGuerrier(page: Page, nom: string): Promise<void> {
    const fiche = page.locator("#senechal-sheet");
    await fiche.locator("[data-tab=build]").click();
    await fiche.getByTestId("create-name").fill(nom);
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
    await page.locator(".sheet-close").click();
}

const NOMS = ["Aldric", "Bérénice", "Cassandre", "Dorian"];

test("une séance complète : MJ, 4 joueurs et un téléphone", async ({ browser }) => {
    test.setTimeout(420_000);
    const mj = await creerCompte(browser, "mj");
    const joueurs: Participant[] = [];
    for (const prefixe of ["aldric", "berenice", "cassandre", "dorian"]) joueurs.push(await creerCompte(browser, prefixe));
    const { campagne, code } = await creerCampagne(mj);
    for (const joueur of joueurs) await rejoindre(joueur, code);
    for (const participant of [mj, ...joueurs]) {
        await expect(participant.page.locator("html")).toHaveAttribute("data-senechal-combat", "charge", {
            timeout: 30_000,
        });
    }
    const mjPage = mj.page;
    const taille = mjPage.viewportSize()!;
    const positions = NOMS.map((_, index) => ({
        x: Math.round(taille.width * (0.3 + 0.1 * index)),
        y: Math.round(taille.height * 0.45),
    }));
    const gobelin = { x: Math.round(taille.width * 0.75), y: Math.round(taille.height * 0.45) };

    // Chaque joueur pose son token et crée son personnage
    for (const [index, joueur] of joueurs.entries()) {
        const { x, y } = positions[index]!;
        await dessinerToken(joueur.page, x, y);
        await menuToken(joueur.page, x, y, "Fiche de personnage");
        await creerGuerrier(joueur.page, NOMS[index]!);
    }

    // Dorian suit la séance aussi sur son téléphone
    const telephone = await surTelephone(browser, joueurs[3]!);
    const tel = telephone.page;
    await tel.goto(urlPartie(mj, campagne));
    await tel.locator("#senechal-phone-token").selectOption({ index: 1 });
    await expect(tel.getByTestId("phone-character")).toHaveText("Dorian", { timeout: 20_000 });

    // Le MJ forme le groupe
    for (const { x, y } of positions) await menuToken(mjPage, x, y, "Ajouter au groupe");
    await outil(mjPage, "party");
    const groupe = mjPage.locator("#senechal-party");
    for (const nom of NOMS) await expect(groupe.locator(`[data-member='${nom}'] [data-field=xp]`)).toHaveText("0", { timeout: 20_000 });
    await fermerOutil(mjPage);

    // Journal et document pour tout le monde
    await outil(mjPage, "journal");
    const journalMj = mjPage.locator("#senechal-journal");
    await journalMj.locator("[data-action=new-entry]").click();
    await journalMj.locator("[data-field=entry-title]").fill("Les gobelins de la colline");
    await journalMj.locator("[data-field=entry-text]").fill("Une bande de gobelins rançonne les voyageurs.");
    await journalMj.locator("[data-action=save-entry]").click();
    await fermerOutil(mjPage);
    await outil(mjPage, "documents");
    const documentsMj = mjPage.locator("#senechal-documents");
    await documentsMj.locator("[data-field=document-title]").fill("Avis de recherche");
    await documentsMj.locator("[data-field=document-text]").fill("Récompense : 50 po par gobelin.");
    await documentsMj.locator("[data-action=send-document]").click();
    await expect(documentsMj.locator("[data-document='Avis de recherche']")).toBeVisible();
    await fermerOutil(mjPage);
    for (const joueur of joueurs) {
        await outil(joueur.page, "journal");
        await expect(joueur.page.locator("#senechal-journal [data-entry='Les gobelins de la colline']")).toBeVisible({
            timeout: 20_000,
        });
        await fermerOutil(joueur.page);
        await outil(joueur.page, "documents");
        await expect(joueur.page.locator("#senechal-documents [data-document='Avis de recherche']")).toBeVisible({
            timeout: 20_000,
        });
        await fermerOutil(joueur.page);
    }

    // Combat : un gobelin, tout le monde dans l'initiative
    await dessinerToken(mjPage, gobelin.x, gobelin.y);
    await menuToken(mjPage, gobelin.x, gobelin.y, "Lier à une créature du SRD…");
    const invite = mjPage.locator(".modal-body input[type=text]").last();
    await invite.fill("Combattant gobelin");
    await invite.press("Enter");
    await expect(invite).toBeHidden();
    for (const point of [gobelin, ...positions]) {
        await menuToken(mjPage, point.x, point.y, "Ajouter à l'initiative");
        await fermerInitiative(mjPage);
    }
    await menuToken(mjPage, gobelin.x, gobelin.y, "Panneau de combat");
    const panneau = mjPage.locator("#senechal-combat");
    const lignes = NOMS.map((nom) => panneau.locator(`[data-combatant='${nom}']`));
    for (const ligne of lignes) await expect(ligne.locator("[data-field=hp]")).toHaveText("12", { timeout: 20_000 });

    // Initiative : trois joueurs lancent depuis l'ordinateur, Dorian depuis son téléphone
    await panneau.locator("[data-action=roll-initiative]").click();
    for (const joueur of joueurs.slice(0, 3)) {
        await joueur.page.locator("#senechal-roll-prompt [data-request=roll]").getByRole("button", { name: "Lancer" }).click();
    }
    await tel.getByTestId("phone-requests").locator("[data-request=roll]").getByRole("button").click();
    for (const ligne of lignes) await expect(ligne.locator("td").nth(1)).not.toHaveText("—", { timeout: 20_000 });
    await panneau.locator("[data-action=toggle-initiative]").click();
    await fermerInitiative(mjPage);
    for (const joueur of joueurs) await fermerInitiative(joueur.page);

    // Le gobelin lance une sauvegarde de Dextérité DD 10 à tout le groupe
    await panneau.locator("[data-combatant='Combattant gobelin']").getByRole("button", { name: /Combattant gobelin/ }).click();
    for (const ligne of lignes) await ligne.locator("[data-field=target]").check();
    await panneau.locator("details.manual summary").click();
    await panneau.locator("[data-field=manual-dc]").fill("10");
    await panneau.locator("[data-action=ask-save]").click();
    for (const joueur of joueurs.slice(0, 3)) {
        await joueur.page.locator("#senechal-roll-prompt [data-request=save]").getByRole("button", { name: "Lancer" }).click();
    }
    await tel.getByTestId("phone-requests").locator("[data-request=save]").getByRole("button").click();
    const journal = panneau.locator("[data-section=log]");
    await expect
        .poll(async () => (await journal.innerText()).match(/Sauvegarde, (?:réussite|échec)/g)?.length ?? 0, {
            timeout: 30_000,
        })
        .toBeGreaterThanOrEqual(4);
    await panneau.locator("[data-action=toggle-initiative]").click();

    // Fin de séance : 400 PX répartis entre les 4 personnages, visibles sur le téléphone de Dorian
    await outil(mjPage, "party");
    await groupe.getByTitle("Tout cocher").click();
    await groupe.locator("[data-field=reward-xp]").fill("400");
    await groupe.locator("[data-action=reward-xp]").click();
    for (const nom of NOMS) await expect(groupe.locator(`[data-member='${nom}'] [data-field=xp]`)).toHaveText("100");
    await mjPage.screenshot({ path: test.info().outputPath("seance.png") });

    for (const participant of [mj, ...joueurs, telephone]) await participant.page.context().close();
});
