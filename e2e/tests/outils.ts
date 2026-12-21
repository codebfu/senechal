import { devices, expect, type Browser, type Locator, type Page } from "@playwright/test";

// Outils partagés par les tests de bout en bout : comptes, campagnes et outil de dés.

export interface Participant {
    name: string;
    page: Page;
    password: string;
}

function suffixe(): string {
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// Crée un compte et ouvre sa session dans un contexte de navigateur séparé (cookies indépendants)
export async function creerCompte(browser: Browser, prefixe: string): Promise<Participant> {
    const context = await browser.newContext();
    const page = await context.newPage();
    const name = `${prefixe}-${suffixe()}`;
    const password = `Mdp-${suffixe()}-${suffixe()}`;
    expect((await page.request.post("/api/register", { data: { username: name, password } })).ok()).toBe(true);
    expect((await page.request.post("/api/login", { data: { username: name, password } })).ok()).toBe(true);
    return { name, page, password };
}

// Ouvre une deuxième session du même compte sur un téléphone émulé (écran tactile étroit)
export async function surTelephone(browser: Browser, participant: Participant): Promise<Participant> {
    const context = await browser.newContext({ ...devices["Pixel 7"] });
    const page = await context.newPage();
    const data = { username: participant.name, password: participant.password };
    expect((await page.request.post("/api/login", { data })).ok()).toBe(true);
    return { ...participant, page };
}

export function urlPartie(mj: Participant, campagne: string): string {
    return `/game/${encodeURIComponent(mj.name)}/${encodeURIComponent(campagne)}`;
}

// Crée une campagne et l'ouvre pour le MJ ; renvoie le code d'invitation envoyé au MJ par le serveur
export async function creerCampagne(mj: Participant): Promise<{ campagne: string; code: string }> {
    const campagne = `campagne-${suffixe()}`;
    expect((await mj.page.request.post("/api/rooms", { data: { name: campagne, logo: -1 } })).ok()).toBe(true);

    const code = new Promise<string>((resolve) => {
        mj.page.on("websocket", (socket) =>
            socket.on("framereceived", ({ payload }) => {
                const match = /"invitationCode":"([^"]+)"/.exec(String(payload));
                if (match) resolve(match[1]!);
            }),
        );
    });
    await ouvrirPartie(mj, urlPartie(mj, campagne));
    return { campagne, code: await code };
}

export async function rejoindre(joueur: Participant, code: string): Promise<void> {
    const reponse = await joueur.page.request.post("/api/invite", { data: { code } });
    expect(reponse.ok()).toBe(true);
    const { sessionUrl } = (await reponse.json()) as { sessionUrl: string };
    await ouvrirPartie(joueur, sessionUrl);
}

export async function ouvrirPartie(participant: Participant, url: string): Promise<void> {
    await participant.page.goto(url);
    await expect(participant.page.locator("#Dice-selector")).toBeVisible({ timeout: 30_000 });
}

// Outil de dés

export async function ouvrirDes(page: Page): Promise<void> {
    await page.locator("#Dice-selector").click();
    await expect(page.locator("#dice-main")).toBeVisible();
    await page.locator("#dice-main .drawer-toggle", { hasText: "Historique" }).click();
    await expect(page.locator("#dice-history-drawer")).toBeVisible();
}

export async function partagerAvec(page: Page, choix: "Tous" | "MJ" | "Joueurs" | "Aucun"): Promise<void> {
    const groupe = page.locator("#common-options .vertical-label-plus-group", { hasText: "Partager" });
    await groupe.getByText(choix, { exact: true }).click();
    await expect(groupe.locator(".selected")).toHaveText(choix);
}

export async function lancer(page: Page, expression: string): Promise<void> {
    await page.locator("#dice-main #input").click();
    await page.keyboard.type(expression);
    await page.locator("#roll-button").click();
}

// Entrées de l'historique des dés dont l'expression contient ce nombre
export function jets(page: Page, nombre: string): Locator {
    const expression = page.locator(".history-grid-input", { hasText: new RegExp(`\\b${nombre}\\b`) });
    return page.locator("#dice-history .dice-history-entry").filter({ has: expression });
}

export async function resultat(entree: Locator): Promise<number> {
    return Number.parseInt((await entree.locator(".history-grid-result").innerText()).trim(), 10);
}
