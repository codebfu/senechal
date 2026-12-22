import { describe, expect, it } from "vitest";

import { darken, darkTheme } from "../../theme/sombre";

describe("thème sombre", () => {
    it("assombrit les fonds clairs et éclaircit les textes foncés", () => {
        expect(darken("white", "background")).toMatch(/^#2[0-9a-f]2[0-9a-f]2[0-9a-f]$/);
        expect(darken("black", "text")).toMatch(/^#e[0-9a-f]e[0-9a-f]e[0-9a-f]$/);
    });

    it("garde les couleurs déjà adaptées", () => {
        expect(darken("white", "text")).toBe("white");
        expect(darken("black", "background")).toBe("black");
        expect(darken("inherit", "text")).toBe("inherit");
    });

    it("remplace les couleurs de PlanarAlly par du doré, transparence comprise", () => {
        expect(darken("#ffa8bf", "text")).toBe("#d9b45f");
        expect(darken("5px solid rgba(219, 0, 59, 1)", "border")).toBe("5px solid #a8894a");
        expect(darken("rgba(219, 0, 59, 0.5)", "text")).toBe("rgba(217, 180, 95, 0.5)");
    });

    it("ne touche ni aux adresses, ni aux dégradés d'un sélecteur de couleur", () => {
        expect(darken("url(white.png)", "background")).toBe("url(white.png)");
        expect(darken("linear-gradient(to right, white, red)", "background")).toBe(
            "linear-gradient(to right, white, red)",
        );
    });

    it("ne convertit une déclaration qu'une fois et ignore les bibliothèques", () => {
        const declaration = { prop: "background-color", value: "white" };
        darkTheme.Declaration(declaration);
        const once = declaration.value;
        darkTheme.Declaration(declaration);
        expect(declaration.value).toBe(once);

        const library = {
            prop: "color",
            value: "black",
            source: { input: { file: "D:\\x\\node_modules\\y\\index.css" } },
        };
        darkTheme.Declaration(library);
        expect(library.value).toBe("black");
    });
});
