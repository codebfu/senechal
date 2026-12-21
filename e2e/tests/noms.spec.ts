import { expect, test, type Page } from "@playwright/test";

import { creerCampagne, creerCompte, rejoindre, type Participant } from "./outils";

// Lot 1, C4 : le nom d'un token n'est envoyé qu'à ses propriétaires et au MJ ; les autres joueurs ne reçoivent
// aucun nom. Le MJ peut imposer un nom, que le joueur ne peut alors ni changer ni révéler.

test.describe.configure({ mode: "serial" });

let mj: Participant;
let alice: Participant;
let bruno: Participant;
// Tout ce que le serveur a envoyé à chacun, pour vérifier qu'un nom ne fuit dans aucun message
const recu = new Map<Page, string[]>();

function ecouter(page: Page): void {
    const messages: string[] = [];
    recu.set(page, messages);
    page.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => messages.push(String(payload))));
}

function aRecu(participant: Participant, texte: string): boolean {
    return recu.get(participant.page)!.some((message) => message.includes(texte));
}

const suffixe = Date.now().toString(36);
const nomChoisi = `Vael-${suffixe}`;
const nomImpose = `Inconnu-${suffixe}`;

// Centre de la zone de jeu, loin des panneaux
async function centre(page: Page): Promise<{ x: number; y: number }> {
    const taille = page.viewportSize()!;
    return { x: Math.round(taille.width * 0.35), y: Math.round(taille.height * 0.45) };
}

async function ouvrirProprietes(page: Page): Promise<void> {
    const { x, y } = await centre(page);
    await page.locator("#Select-selector").click();
    await page.mouse.click(x, y);
    await page.mouse.click(x, y, { button: "right" });
    await page.getByText("Afficher les propriétés", { exact: true }).click();
    await expect(page.locator("#shapeselectiondialog-name")).toBeVisible();
}

async function fermerProprietes(page: Page): Promise<void> {
    await page.keyboard.press("Escape");
    await expect(page.locator("#shapeselectiondialog-name")).toHaveCount(0);
}

test.beforeAll(async ({ browser }) => {
    mj = await creerCompte(browser, "mj");
    alice = await creerCompte(browser, "alice");
    bruno = await creerCompte(browser, "bruno");
    for (const participant of [mj, alice, bruno]) ecouter(participant.page);
    const { code } = await creerCampagne(mj);
    await rejoindre(alice, code);
    await rejoindre(bruno, code);
});

test.afterAll(async () => {
    for (const participant of [mj, alice, bruno]) await participant?.page.context().close();
});

test("le nom choisi par le joueur n'est envoyé qu'à lui et au MJ", async () => {
    // Alice dessine son token, puis le nomme
    const page = alice.page;
    const { x, y } = await centre(page);
    // L'outil de dessin est dans le mode « Build »
    await page.locator("#tool-status-modes").click();
    await page.locator("#Draw-selector").click();
    await page.mouse.move(x - 40, y - 40);
    await page.mouse.down();
    await page.mouse.move(x + 40, y + 40, { steps: 5 });
    await page.mouse.up();

    await ouvrirProprietes(page);
    await page.screenshot({ path: test.info().outputPath("proprietes-alice.png") });
    await page.locator("#shapeselectiondialog-name").fill(nomChoisi);
    await page.locator("#shapeselectiondialog-name").press("Enter");
    await fermerProprietes(page);

    await expect.poll(() => aRecu(mj, nomChoisi)).toBe(true);
    expect(aRecu(bruno, nomChoisi)).toBe(false);
});

test("le MJ impose un nom que le joueur ne peut ni changer ni révéler", async () => {
    await ouvrirProprietes(mj.page);
    await mj.page.locator("#shapeselectiondialog-name-locked").check();
    await mj.page.locator("#shapeselectiondialog-name").fill(nomImpose);
    await mj.page.locator("#shapeselectiondialog-name").press("Enter");
    await fermerProprietes(mj.page);

    await expect.poll(() => aRecu(alice, nomImpose)).toBe(true);
    await ouvrirProprietes(alice.page);
    await expect(alice.page.locator("#shapeselectiondialog-name")).toHaveValue(nomImpose);
    await expect(alice.page.locator("#shapeselectiondialog-name")).toBeDisabled();
    await expect(alice.page.locator("#shapeselectiondialog-name-locked")).toHaveCount(0);
    await alice.page.screenshot({ path: test.info().outputPath("nom-impose-alice.png") });
    await fermerProprietes(alice.page);
    expect(aRecu(bruno, nomImpose)).toBe(false);

    // Le MJ révèle le nom : Bruno le reçoit enfin
    await ouvrirProprietes(mj.page);
    await mj.page.getByTitle("Basculer public / privé").first().click();
    await fermerProprietes(mj.page);
    await expect.poll(() => aRecu(bruno, nomImpose)).toBe(true);
    expect(aRecu(bruno, nomChoisi)).toBe(false);
});
