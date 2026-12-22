import { join } from "node:path";

import { expect, test } from "@playwright/test";

import { creerCampagne, creerCompte, rejoindre, surTelephone, urlPartie } from "./outils";

// Lot 3 : la fiche créée sur l'ordinateur s'utilise sur téléphone (vue compacte ou complète), et les deux restent
// synchronisées.
test("la fiche s'utilise sur téléphone et reste synchronisée", async ({ browser }) => {
  test.setTimeout(120_000);
  const mj = await creerCompte(browser, "mj");
  const alice = await creerCompte(browser, "alice");
  const { campagne, code } = await creerCampagne(mj);
  await rejoindre(alice, code);

  // Alice dessine son token et importe sa fiche AideDD
  const page = alice.page;
  await expect(page.locator("html")).toHaveAttribute("data-senechal-sheet", "charge", {
    timeout: 30_000,
  });
  const taille = page.viewportSize()!;
  const x = Math.round(taille.width * 0.35);
  const y = Math.round(taille.height * 0.45);
  await page.locator("#tool-status-modes").click();
  await page.locator("#Draw-selector").click();
  await page.mouse.move(x - 40, y - 40);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 40, { steps: 5 });
  await page.mouse.up();
  await page.locator("#tool-status-modes").click();
  await page.locator("#Select-selector").click();
  await page.mouse.click(x, y);
  await page.mouse.click(x, y, { button: "right" });
  await page.getByText("Fiche de personnage", { exact: true }).first().click();
  const fiche = page.locator("#senechal-sheet");
  await fiche.locator("[data-tab=aidedd]").click();
  await fiche
    .getByTestId("aidedd-file")
    .setInputFiles(
      join(
        import.meta.dirname,
        "..",
        "..",
        "mods",
        "packages",
        "aidedd",
        "test",
        "fixtures",
        "ombre.xml",
      ),
    );
  await fiche.getByTestId("aidedd-apply").click();
  await fiche.locator("[data-tab=main]").click();
  const pvOrdinateur = fiche.getByTestId("hp-current");
  const pvMax = Number(await pvOrdinateur.innerText());

  // Sur téléphone : vue compacte avec CA, PV et jets
  const telephone = await surTelephone(browser, alice);
  const tel = telephone.page;
  await tel.goto(urlPartie(mj, campagne));
  await tel.locator("#senechal-phone-token").selectOption({ index: 1 });
  const carte = tel.locator("#senechal-phone-sheet");
  await expect(carte.getByTestId("phone-character")).toHaveText("Ombre");
  await expect(carte.getByTestId("phone-ac")).toHaveText(
    await fiche.locator("[data-stat=ac] .big").innerText(),
  );
  await expect(carte.getByTestId("phone-hp")).toHaveText(String(pvMax));

  // Jet de Discrétion (expertise) depuis le téléphone, vu dans l'historique du téléphone
  await carte.locator("[data-phone-skill=stealth]").click();
  await expect(
    tel.locator("#senechal-phone").getByText("Ombre : Discrétion").first(),
  ).toBeVisible();

  // Dégâts saisis sur le téléphone : l'ordinateur suit
  await carte.getByTestId("phone-hp-amount").fill("4");
  await carte.getByTestId("phone-damage").click();
  await expect(carte.getByTestId("phone-hp")).toHaveText(String(pvMax - 4));
  await expect(pvOrdinateur).toHaveText(String(pvMax - 4));

  // Soins sur l'ordinateur : le téléphone suit
  await fiche.getByTestId("hp-amount").fill("2");
  await fiche.getByRole("button", { name: "Soins" }).click();
  await expect(carte.getByTestId("phone-hp")).toHaveText(String(pvMax - 2));

  // Fiche complète : inventaire visible
  await carte.locator("[data-view=full]").click();
  await expect(carte.getByTestId("phone-inventory")).toContainText("Cape elfique");
  await tel.screenshot({ path: test.info().outputPath("fiche-telephone.png"), fullPage: true });

  for (const participant of [mj, alice, telephone]) await participant.page.context().close();
});
