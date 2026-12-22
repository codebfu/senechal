import { expect, test, type Page, type WebSocket } from "@playwright/test";

import { creerCampagne, creerCompte, urlPartie } from "./outils";

// Import de cartes : Universal VTT dans un nouveau lieu, scène Foundry dans le lieu actuel.

// Image unie de 100 × 80 pixels, créée dans la page
async function creerImage(page: Page, couleur: string): Promise<string> {
    return page.evaluate((fond) => {
        const canvas = document.createElement("canvas");
        canvas.width = 100;
        canvas.height = 80;
        const contexte = canvas.getContext("2d")!;
        contexte.fillStyle = fond;
        contexte.fillRect(0, 0, 100, 80);
        return canvas.toDataURL("image/png").split(",")[1]!;
    }, couleur);
}

async function ouvrirImport(page: Page): Promise<void> {
    // Appelé sur une partie qui vient d'être chargée : le menu est replié
    await page.locator(".rm-toggler").hover();
    await page.locator("#rm-settings").click();
    await page.locator("#menu-map-import").click();
    await expect(page.locator("#senechal-map-import")).toBeVisible();
}

interface Forme {
    type_: string;
    x: number;
    y: number;
    width?: number;
    height?: number;
    vertices?: string;
    is_door: boolean;
    movement_obstruction: boolean;
    vision_obstruction: number;
    auras: { value: number; dim: number; vision_source: boolean }[];
}

// Contenu du lieu tel que le serveur l'envoie au rechargement de la partie
async function recharger(page: Page, url: string): Promise<{ calques: Map<string, Forme[]>; lieux: string[] }> {
    const calques = new Map<string, Forme[]>();
    let lieux: string[] = [];
    const ecoute = (socket: WebSocket): void => {
        socket.on("framereceived", ({ payload }) => {
            const message = String(payload);
            const debut = message.indexOf("[");
            if (message.includes('"Board.Floor.Set"')) {
                const [, etage] = JSON.parse(message.slice(debut)) as [
                    string,
                    { layers: { name: string; shapes: Forme[] }[] },
                ];
                for (const calque of etage.layers) calques.set(calque.name, calque.shapes);
            } else if (message.includes('"Board.Locations.Set"')) {
                const [, liste] = JSON.parse(message.slice(debut)) as [string, { name: string }[]];
                lieux = liste.map((lieu) => lieu.name);
            }
        });
    };
    page.on("websocket", ecoute);
    await page.reload();
    await expect(page.locator("#Dice-selector")).toBeVisible({ timeout: 30_000 });
    await expect.poll(() => calques.size).toBeGreaterThan(3);
    page.off("websocket", ecoute);
    expect(page.url()).toContain(url);
    return { calques, lieux };
}

test("le MJ importe une carte Universal VTT puis une scène Foundry", async ({ browser }) => {
    test.setTimeout(90_000);
    const mj = await creerCompte(browser, "mj");
    const { page } = mj;
    const { campagne } = await creerCampagne(mj);
    const url = urlPartie(mj, campagne);

    const segment = (x1: number, y1: number, x2: number, y2: number) => [
        { x: x1, y: y1 },
        { x: x2, y: y2 },
    ];
    const uvtt = {
        format: 0.3,
        resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: 10, y: 8 }, pixels_per_grid: 10 },
        line_of_sight: [segment(1, 1, 5, 1), segment(1, 1, 1, 6)],
        portals: [{ position: { x: 5, y: 2 }, bounds: segment(5, 1, 5, 2), closed: true, rotation: 0 }],
        lights: [{ position: { x: 3, y: 3 }, range: 4, intensity: 1, color: "ffeccd8b", shadows: true }],
        image: await creerImage(page, "#446644"),
    };
    await ouvrirImport(page);
    await page.locator("#map-import-file").setInputFiles({
        name: "Donjon.dd2vtt",
        mimeType: "application/octet-stream",
        buffer: Buffer.from(JSON.stringify(uvtt)),
    });
    await expect(page.locator("#map-import-summary")).toHaveText(
        "10 × 8 cases — murs : 2, portes : 1, lumières : 1",
    );
    await page.screenshot({ path: test.info().outputPath("fenetre.png") });
    await page.locator("#map-import-name").fill("Le donjon");
    await page.locator("#map-import-submit").click();
    await expect(page.locator("#senechal-map-import")).toHaveCount(0, { timeout: 30_000 });
    await page.screenshot({ path: test.info().outputPath("donjon.png") });

    let { calques, lieux } = await recharger(page, url);
    expect(lieux).toContain("Le donjon");
    expect(lieux).toHaveLength(2);
    // Une case fait 50 unités
    expect(calques.get("map")).toMatchObject([{ type_: "assetrect", x: 0, y: 0, width: 500, height: 400 }]);
    const traits = calques.get("fow")!;
    expect(traits).toHaveLength(3);
    expect(traits.every((trait) => trait.movement_obstruction && trait.vision_obstruction > 0)).toBe(true);
    expect(traits.filter((trait) => trait.is_door)).toMatchObject([{ x: 250, y: 50 }]);
    // 4 cases de 5 pieds
    expect(calques.get("tokens")).toMatchObject([
        { x: 150, y: 150, auras: [{ value: 20, dim: 0, vision_source: true }] },
    ]);

    // La porte importée s'ouvre d'un clic. Après l'import, la carte (500 × 400) était centrée à l'écran.
    const taille = page.viewportSize()!;
    const x = taille.width / 2;
    // La longueur d'une case à l'écran dépend de l'échelle : on cherche le trait en descendant depuis le haut
    let trouvee = false;
    for (let y = taille.height / 2 - 160; y < taille.height / 2 - 60 && !trouvee; y += 6) {
        await page.mouse.move(x, y);
        await page.waitForTimeout(40);
        trouvee = (await page.evaluate(() => document.body.style.cursor)).includes("lock");
    }
    expect(trouvee).toBe(true);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(500);
    ({ calques } = await recharger(page, url));
    expect(calques.get("fow")!.filter((trait) => trait.is_door)).toMatchObject([
        { movement_obstruction: false, vision_obstruction: 0 },
    ]);

    // Scène Foundry sans image, dans le lieu actuel : l'image est demandée
    const scene = {
        name: "Crypte",
        width: 1000,
        height: 800,
        padding: 0,
        grid: { type: 1, size: 100, distance: 5, units: "ft" },
        background: { src: "cartes/crypte.png" },
        walls: [{ c: [0, 0, 300, 0], move: 20, sight: 20, door: 0, dir: 0 }],
        lights: [],
    };
    await ouvrirImport(page);
    await page.locator("#map-import-file").setInputFiles({
        name: "fvtt-Scene-crypte.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(scene)),
    });
    await expect(page.locator("#senechal-map-import")).toContainText("crypte.png");
    await expect(page.locator("#map-import-submit")).toBeDisabled();
    await page.locator("#map-import-image").setInputFiles({
        name: "crypte.png",
        mimeType: "image/png",
        buffer: Buffer.from(await creerImage(page, "#444466"), "base64"),
    });
    await page.getByText("Poser dans le lieu actuel").click();
    await page.locator("#map-import-submit").click();
    await expect(page.locator("#senechal-map-import")).toHaveCount(0, { timeout: 30_000 });

    ({ calques, lieux } = await recharger(page, url));
    expect(lieux).toHaveLength(2);
    expect(calques.get("map")).toHaveLength(2);
    expect(calques.get("map")![1]).toMatchObject({ width: 500, height: 400 });
    expect(calques.get("fow")).toHaveLength(4);

    // Fichier illisible : message clair, rien n'est importé
    await ouvrirImport(page);
    await page.locator("#map-import-file").setInputFiles({
        name: "faux.uvtt",
        mimeType: "application/octet-stream",
        buffer: Buffer.from("ceci n'est pas une carte"),
    });
    await expect(page.locator("#map-import-error")).toHaveText("Ce fichier n'est pas une carte lisible.");
    await expect(page.locator("#map-import-submit")).toBeDisabled();
    await page.context().close();
});

test("une carte garde sa taille en cases et peut être redimensionnée", async ({ browser }) => {
    test.setTimeout(90_000);
    const mj = await creerCompte(browser, "mj");
    const { page } = mj;
    const { campagne } = await creerCampagne(mj);
    const url = urlPartie(mj, campagne);
    const fichier = {
        name: "Grotte.dd2vtt",
        mimeType: "application/octet-stream",
        buffer: Buffer.from(
            JSON.stringify({
                format: 0.3,
                resolution: { map_origin: { x: 0, y: 0 }, map_size: { x: 5, y: 4 }, pixels_per_grid: 20 },
                line_of_sight: [
                    [
                        { x: 1, y: 1 },
                        { x: 3, y: 1 },
                    ],
                ],
                portals: [],
                lights: [],
                image: await creerImage(page, "#665544"),
            }),
        ),
    };

    // Fenêtre d'import : doubler la largeur double aussi la hauteur et les murs
    await ouvrirImport(page);
    await page.locator("#map-import-file").setInputFiles(fichier);
    await expect(page.locator("#map-import-columns")).toHaveValue("5");
    await page.locator("#map-import-columns").fill("0");
    await page.locator("#map-import-columns").blur();
    await expect(page.locator("#map-import-submit")).toBeDisabled();
    await page.locator("#map-import-columns").fill("10");
    await page.locator("#map-import-columns").blur();
    await expect(page.locator("#map-import-rows")).toHaveValue("8");
    await page.screenshot({ path: test.info().outputPath("taille.png") });
    await page.locator("#map-import-submit").click();
    await expect(page.locator("#senechal-map-import")).toHaveCount(0, { timeout: 30_000 });
    let { calques } = await recharger(page, url);
    expect(calques.get("map")).toMatchObject([{ x: 0, y: 0, width: 500, height: 400 }]);
    expect(calques.get("fow")).toMatchObject([{ x: 100, y: 100 }]);

    // Gestionnaire de ressources : la carte glissée sur la partie prend sa taille en cases, pas celle de ses pixels
    await page.locator('.layer:has(img[src$="map.svg"])').click();
    await page.locator(".rm-toggler").hover();
    await page.locator("#rm-settings").click();
    await page.getByRole("button", { name: "Ressources" }).click();
    await page.locator("#files").setInputFiles(fichier);
    const ressource = page.locator("[draggable=true]", { hasText: "Grotte" });
    await expect(ressource).toBeVisible({ timeout: 15_000 });
    const taille = page.viewportSize()!;
    await ressource.dragTo(page.locator("#board"), {
        targetPosition: { x: taille.width - 250, y: taille.height - 250 },
    });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: test.info().outputPath("ressource.png") });
    ({ calques } = await recharger(page, url));
    expect(calques.get("map")).toHaveLength(2);
    expect(calques.get("map")![1]).toMatchObject({ width: 250, height: 200 });

    // Une carte déjà posée se redimensionne avec l'outil « Carte »
    await page.locator('.layer:has(img[src$="map.svg"])').click();
    await page.locator("#tool-status-modes").click();
    await page.locator("#Map-selector").click();
    await page.mouse.click(taille.width - 230, taille.height - 230);
    await page.locator("#map-selection-choice #next").click();
    await page.locator("#map-g-x").fill("15");
    await page.locator("#map-g-y").fill("12");
    await page.locator("#map-buttons .apply").click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: test.info().outputPath("outil.png") });
    ({ calques } = await recharger(page, url));
    expect(calques.get("map")![1]).toMatchObject({ width: 750, height: 600 });
});
