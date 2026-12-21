import { expect, test, type Page } from "@playwright/test";

import { creerCampagne, creerCompte, jets, lancer, ouvrirDes, partagerAvec, rejoindre, type Participant } from "./outils";

// Lot 1, C3 : le MJ prend le contrôle d'un joueur (« jouer en tant que ») avec son accord, ou sans réponse au bout
// de 30 secondes ; le joueur est alors en lecture seule et peut reprendre la main. Le MJ peut aussi « voir comme »
// un joueur, qui en est averti.

test.describe.configure({ mode: "serial" });

let mj: Participant;
let alice: Participant;
let bruno: Participant;

test.beforeAll(async ({ browser }) => {
    mj = await creerCompte(browser, "mj");
    alice = await creerCompte(browser, "alice");
    bruno = await creerCompte(browser, "bruno");
    const { code } = await creerCampagne(mj);
    await rejoindre(alice, code);
    await rejoindre(bruno, code);
});

test.afterAll(async () => {
    for (const participant of [mj, alice, bruno]) await participant?.page.context().close();
});

// Menu du MJ, rubrique « Prise de contrôle »
async function ligneJoueur(page: Page, joueur: Participant) {
    const ligne = page.locator(`#menu-takeover [data-player="${joueur.name}"]`);
    if (!(await ligne.isVisible())) {
        if (!(await page.locator("#menu").isVisible())) {
            await page.locator(".rm-toggler").hover();
            await page.locator("#rm-settings").click();
        }
        await page.locator("#menu .menu-accordion", { hasText: "Prise de contrôle" }).click();
    }
    await expect(ligne).toBeVisible();
    return ligne;
}

async function demanderControle(joueur: Participant): Promise<void> {
    await (await ligneJoueur(mj.page, joueur)).locator(".takeover-action.play").click();
    await expect(mj.page.locator(`.takeover-pill[data-takeover="${joueur.name}"]`)).toContainText("Demande envoyée");
}

function toast(page: Page, texte: string) {
    return page.locator(".Vue-Toastification__toast", { hasText: texte });
}

test("le joueur peut refuser la prise de contrôle", async () => {
    await demanderControle(alice);
    const demande = alice.page.locator("#senechal-takeover-request");
    await expect(demande).toContainText(`${mj.name} demande à jouer à votre place`);
    await expect(demande).toContainText(/accordé dans \d+ s/);
    await demande.getByRole("button", { name: "Refuser" }).click();

    await expect(demande).toHaveCount(0);
    await expect(toast(mj.page, `${alice.name} a refusé`)).toBeVisible();
    await expect(mj.page.locator(`.takeover-pill[data-takeover="${alice.name}"]`)).toHaveCount(0);
});

test("le MJ joue à la place du joueur, qui est en lecture seule et peut reprendre la main", async () => {
    await demanderControle(alice);
    await alice.page.locator("#senechal-takeover-request").getByRole("button", { name: "Accepter" }).click();

    const calque = alice.page.locator("#senechal-takeover-overlay");
    await expect(calque).toContainText(`${mj.name} joue à votre place`);
    await expect(mj.page.locator(`.takeover-pill[data-takeover="${alice.name}"]`)).toContainText(
        `Vous jouez à la place de ${alice.name}`,
    );
    await expect(toast(mj.page, `${alice.name} a accepté`)).toBeVisible();
    // Les autres joueurs savent qui est contrôlé
    await expect(bruno.page.locator(".takeover-pill", { hasText: `joue à la place de ${alice.name}` })).toBeVisible();

    // Lecture seule : la souris ne passe plus à travers le calque
    const bloque = await alice.page.evaluate(() => {
        const element = document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 20);
        return element?.closest("#senechal-takeover-overlay") !== null;
    });
    expect(bloque).toBe(true);

    // Le MJ lance au nom d'Alice
    await ouvrirDes(bruno.page);
    await ouvrirDes(mj.page);
    await expect(mj.page.locator("#senechal-roll-as")).toHaveValue(alice.name);
    await partagerAvec(mj.page, "Tous");
    await lancer(mj.page, "1d20+713");
    const entree = jets(bruno.page, "713").first();
    await expect(entree).toBeVisible();
    await expect(entree).toContainText(alice.name);
    await expect(entree).toContainText(`par ${mj.name}`);

    // Le journal du joueur note le jet
    await expect(calque.locator(".journal")).toContainText("Jet de dés : 1d20+713");
    await alice.page.screenshot({ path: test.info().outputPath("joueur-controle.png") });

    // Alice reprend la main
    await calque.getByRole("button", { name: "Reprendre la main" }).click();
    await expect(calque).toHaveCount(0);
    await expect(toast(alice.page, "Vous avez repris la main")).toBeVisible();
    await expect(toast(mj.page, `${alice.name} a repris la main`)).toBeVisible();
    await expect(mj.page.locator("#senechal-roll-as")).toHaveCount(0);
});

test("sans réponse au bout de 30 secondes, le contrôle est accordé ; le MJ peut rendre la main", async () => {
    test.setTimeout(90_000);
    await demanderControle(bruno);
    await expect(bruno.page.locator("#senechal-takeover-request")).toBeVisible();

    const calque = bruno.page.locator("#senechal-takeover-overlay");
    await expect(calque).toBeVisible({ timeout: 40_000 });
    await expect(calque.locator(".journal")).toContainText("accordé automatiquement");
    await expect(toast(mj.page, `Contrôle de ${bruno.name} accordé automatiquement`)).toBeVisible();

    const pastille = mj.page.locator(`.takeover-pill[data-takeover="${bruno.name}"]`);
    await pastille.getByRole("button", { name: "Rendre la main" }).click();
    await expect(calque).toHaveCount(0);
    await expect(toast(bruno.page, "Le MJ vous a rendu la main")).toBeVisible();
    await expect(pastille).toHaveCount(0);
});

test("le MJ voit comme un joueur, qui en est averti", async () => {
    await (await ligneJoueur(mj.page, alice)).locator(".takeover-action.view").click();
    await expect(mj.page.locator("#senechal-viewing-as")).toContainText(`Vous voyez comme ${alice.name}`);
    await expect(alice.page.locator("#senechal-viewed-by")).toContainText(`${mj.name} voit votre écran`);
    await expect(bruno.page.locator("#senechal-viewed-by")).toHaveCount(0);

    await mj.page.locator("#senechal-viewing-as").getByRole("button", { name: "Arrêter de voir comme" }).click();
    await expect(mj.page.locator("#senechal-viewing-as")).toHaveCount(0);
    await expect(alice.page.locator("#senechal-viewed-by")).toHaveCount(0);
});
