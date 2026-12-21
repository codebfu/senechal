import { expect, test } from "@playwright/test";

import { creerCampagne, creerCompte, jets, lancer, ouvrirDes } from "./outils";

// Lot 1, C2 : l'animation 3D tombe sur les valeurs tirées par le serveur.
// Le module d'animation vérifie lui-même, dans Babylon, la face affichée par chaque dé ;
// en cas d'échec il revient aux dés 2D et l'écrit dans la console.

test("l'animation 3D montre les valeurs tirées par le serveur", async ({ browser }) => {
    test.setTimeout(120_000);
    const joueur = await creerCompte(browser, "trois-d");
    await creerCampagne(joueur);
    const page = joueur.page;

    const avertissements: string[] = [];
    page.on("console", (message) => {
        if (message.type() === "warning" || message.type() === "error") avertissements.push(message.text());
    });

    await ouvrirDes(page);
    const des3d = page.locator("#common-options .vertical-label-plus-group", { hasText: "Dés 3D" });
    await des3d.getByText("Activé", { exact: true }).click();
    await expect(des3d.locator(".selected")).toHaveText("Activé");

    // Tous les dés, plus avantage (garder), caractéristiques (écarter) et minimum
    const lancers = ["1d4+1d6+1d8+1d10+1d12+1d20+1d100+11", "2d20kh1+22", "4d6pl1+33", "1d20mi10+44"];
    for (const [index, expression] of lancers.entries()) {
        await lancer(page, expression);
        await expect(jets(page, String(11 * (index + 1)))).toHaveCount(1, { timeout: 30_000 });
        await page.screenshot({ path: test.info().outputPath(`lancer-${index + 1}.png`) });
    }

    expect(avertissements.filter((texte) => texte.includes("3D"))).toEqual([]);
});
