import { expect, test } from "@playwright/test";

import {
    creerCampagne,
    creerCompte,
    jets,
    lancer,
    ouvrirDes,
    partagerAvec,
    rejoindre,
    resultat,
    surTelephone,
    urlPartie,
    type Participant,
} from "./outils";

// Lot 1, C6 : squelette de la page téléphone. Sur téléphone, la partie s'ouvre sur cette page (lien vers la vue
// normale) ; le joueur y choisit son token, lance les dés tirés par le serveur, voit les jets et répond au MJ.

test.describe.configure({ mode: "serial" });

let mj: Participant;
let alice: Participant;
let telephone: Participant;
let campagne: string;

test.beforeAll(async ({ browser }) => {
    mj = await creerCompte(browser, "mj");
    alice = await creerCompte(browser, "alice");
    const creee = await creerCampagne(mj);
    campagne = creee.campagne;
    await rejoindre(alice, creee.code);

    // Alice dessine un token sur son ordinateur : il lui appartient
    const page = alice.page;
    const taille = page.viewportSize()!;
    const x = Math.round(taille.width * 0.35);
    const y = Math.round(taille.height * 0.45);
    await page.locator("#tool-status-modes").click();
    await page.locator("#Draw-selector").click();
    await page.mouse.move(x - 40, y - 40);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 40, { steps: 5 });
    await page.mouse.up();

    telephone = await surTelephone(browser, alice);
});

test.afterAll(async () => {
    for (const participant of [mj, alice, telephone]) await participant?.page.context().close();
});

test("sur téléphone, la partie s'ouvre sur la page téléphone", async () => {
    const page = telephone.page;
    await page.goto(urlPartie(mj, campagne));
    await expect(page).toHaveURL(/\/telephone\//);
    await expect(page.locator("#senechal-phone header .room")).toHaveText(campagne);
    // Le token dessiné par Alice est proposé comme personnage
    await expect(page.locator("#senechal-phone-token option")).toHaveCount(2);
    await page.locator("#senechal-phone-token").selectOption({ index: 1 });
    await page.screenshot({ path: test.info().outputPath("telephone.png"), fullPage: true });
});

test("les dés du téléphone sont tirés par le serveur et vus par le MJ", async () => {
    const page = telephone.page;
    await page.locator('[data-die="20"]').tap();
    await page.locator('[data-die="20"]').tap();
    await expect(page.locator("#senechal-phone-expression")).toHaveValue("2d20");
    await page.locator("#senechal-phone-expression").fill("1d20+417");
    await page.locator("#senechal-phone-roll").tap();
    const total = page.locator("#senechal-phone-last .total");
    await expect(total).toBeVisible();
    const valeur = Number.parseInt(await total.innerText(), 10);
    expect(valeur).toBeGreaterThanOrEqual(418);
    expect(valeur).toBeLessThanOrEqual(437);

    await ouvrirDes(mj.page);
    const entree = jets(mj.page, "417").first();
    await expect(entree).toBeVisible();
    expect(await resultat(entree)).toBe(valeur);

    // Un jet public du MJ arrive dans l'historique du téléphone
    await partagerAvec(mj.page, "Tous");
    await lancer(mj.page, "1d4+529");
    await expect(page.locator("#senechal-phone-history li", { hasText: "1d4+529" })).toBeVisible();
});

test("le joueur répond au MJ depuis son téléphone", async () => {
    const page = telephone.page;
    await mj.page.locator(".rm-toggler").hover();
    await mj.page.locator("#rm-settings").click();
    await mj.page.locator("#menu .menu-accordion", { hasText: "Prise de contrôle" }).click();
    await mj.page.locator(`#menu-takeover [data-player="${alice.name}"] .takeover-action.play`).click();

    const demande = page.locator("#senechal-phone-takeover-request");
    await expect(demande).toContainText(`${mj.name} demande à jouer à votre place`);
    await demande.getByRole("button", { name: "Accepter" }).tap();
    const actif = page.locator("#senechal-phone-takeover-active");
    await expect(actif).toBeVisible();
    // L'ordinateur d'Alice est en lecture seule
    await expect(alice.page.locator("#senechal-takeover-overlay")).toBeVisible();

    await actif.getByRole("button", { name: "Reprendre la main" }).tap();
    await expect(actif).toHaveCount(0);
    await expect(alice.page.locator("#senechal-takeover-overlay")).toHaveCount(0);
});

test("le lien « Vue normale » ouvre la partie complète", async () => {
    const page = telephone.page;
    await page.locator("#senechal-phone-full-view").tap();
    await expect(page).toHaveURL(/\/game\//);
    await expect(page.locator("#Dice-selector")).toBeVisible({ timeout: 30_000 });
    // Le choix est retenu : revenir sur la partie ne renvoie plus vers la page téléphone
    await page.goto(urlPartie(mj, campagne));
    await expect(page.locator("#Dice-selector")).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(/\/game\//);
});
