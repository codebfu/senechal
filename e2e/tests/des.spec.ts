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
    type Participant,
} from "./outils";

// Lot 1, C1 et C5 : les dés sont tirés par le serveur, qui n'envoie chaque jet qu'aux joueurs autorisés à le voir.
// Jets manuels : saisis avec de vrais dés, marqués « manuel » pour tous, interdits si le MJ le décide.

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
    for (const participant of [mj, alice, bruno]) await ouvrirDes(participant.page);
});

test.afterAll(async () => {
    for (const participant of [mj, alice, bruno]) await participant?.page.context().close();
});

test("un jet public est tiré par le serveur et identique pour tous", async () => {
    await partagerAvec(alice.page, "Tous");
    await lancer(alice.page, "1d4+101");

    const valeurs = [];
    for (const participant of [alice, mj, bruno]) {
        const entree = jets(participant.page, "101");
        await expect(entree).toHaveCount(1);
        await expect(entree).toContainText(alice.name);
        valeurs.push(await resultat(entree));
    }
    expect(valeurs[0]).toBeGreaterThanOrEqual(102);
    expect(valeurs[0]).toBeLessThanOrEqual(105);
    expect(new Set(valeurs).size).toBe(1);
});

test("les jets privés et pour le MJ ne sont envoyés qu'au MJ", async () => {
    await partagerAvec(alice.page, "Aucun");
    await lancer(alice.page, "1d4+202");
    await partagerAvec(alice.page, "MJ");
    await lancer(alice.page, "1d4+303");

    for (const participant of [alice, mj]) {
        await expect(jets(participant.page, "202")).toContainText("privé");
        await expect(jets(participant.page, "303")).toContainText("pour le MJ");
    }

    // Jet ciblé vers Bruno : une fois reçu, les jets précédents seraient forcément arrivés avant lui
    await partagerAvec(alice.page, "Joueurs");
    await alice.page.locator(".senechal-dice-options .target", { hasText: bruno.name }).locator("input").check();
    await expect(alice.page.locator(".senechal-dice-options .target")).toHaveCount(1);
    await alice.page.screenshot({ path: test.info().outputPath("destinataires.png") });
    await lancer(alice.page, "1d4+404");

    for (const participant of [alice, mj, bruno]) {
        await expect(jets(participant.page, "404")).toContainText(`pour ${bruno.name}`);
    }
    await expect(jets(bruno.page, "202")).toHaveCount(0);
    await expect(jets(bruno.page, "303")).toHaveCount(0);
});

test("le jet privé d'un MJ n'est vu que par lui", async () => {
    await partagerAvec(mj.page, "Aucun");
    await lancer(mj.page, "1d4+505");
    await expect(jets(mj.page, "505")).toContainText("privé");

    await partagerAvec(mj.page, "Tous");
    await lancer(mj.page, "1d4+606");
    for (const participant of [alice, bruno]) {
        await expect(jets(participant.page, "606")).toHaveCount(1);
        await expect(jets(participant.page, "505")).toHaveCount(0);
    }
});

test("l'historique est rechargé depuis le serveur avec les mêmes règles", async () => {
    await bruno.page.reload();
    await ouvrirDes(bruno.page);
    for (const visible of ["101", "404", "606"]) await expect(jets(bruno.page, visible)).toHaveCount(1);
    for (const cache of ["202", "303", "505"]) await expect(jets(bruno.page, cache)).toHaveCount(0);

    await mj.page.reload();
    await ouvrirDes(mj.page);
    for (const visible of ["101", "202", "303", "404", "505", "606"]) {
        await expect(jets(mj.page, visible)).toHaveCount(1);
    }
    // Le dernier jet du MJ reste affiché en tête de l'outil
    await expect(mj.page.locator("#lastroll-result")).toHaveText(String(await resultat(jets(mj.page, "606"))));
    await mj.page.screenshot({ path: test.info().outputPath("historique-mj.png") });
});

test("un jet manuel est marqué pour tous, et le MJ peut les interdire", async () => {
    await partagerAvec(alice.page, "Tous");
    const vraisDes = alice.page.getByLabel("Vrais dés");
    await vraisDes.check();
    await lancer(alice.page, "2d6+707");

    const saisie = alice.page.locator(".senechal-dice-options .manual-entry");
    await expect(saisie).toBeVisible();
    await alice.page.screenshot({ path: test.info().outputPath("saisie-manuelle.png") });
    // Valeur impossible : le formulaire refuse l'envoi
    const premierDe = saisie.getByLabel("2d6 1");
    await premierDe.fill("7");
    await saisie.getByLabel("2d6 2").fill("4");
    await saisie.getByRole("button", { name: "Valider" }).click();
    expect(await premierDe.evaluate((input: HTMLInputElement) => input.validity.valid)).toBe(false);
    await expect(saisie).toBeVisible();
    await expect(jets(alice.page, "707")).toHaveCount(0);

    await premierDe.fill("3");
    await saisie.getByRole("button", { name: "Valider" }).click();
    await expect(saisie).toHaveCount(0);

    for (const participant of [alice, mj, bruno]) {
        const entree = jets(participant.page, "707");
        await expect(entree).toContainText("manuel");
        expect(await resultat(entree)).toBe(714);
    }

    // Le MJ désactive les jets manuels dans les paramètres de la campagne
    await mj.page.locator("#rm-settings").click();
    await mj.page.getByRole("button", { name: "Paramètres MJ" }).click();
    await mj.page.getByText("Fonctionnalités", { exact: true }).click();
    await mj.page.locator("#enableManualDice").uncheck();

    await expect(vraisDes).toHaveCount(0);
    // Sans l'option, le même lancer est tiré par le serveur
    await lancer(alice.page, "1d4+808");
    await expect(jets(bruno.page, "808")).toHaveCount(1);
    await expect(jets(bruno.page, "808")).not.toContainText("manuel");
});
