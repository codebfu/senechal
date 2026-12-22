import { describe, expect, test } from "vitest";

import { VisionBlock } from "../../../src/game/systems/properties/types";
import { getImageName, getMapCells, scaleMap } from "../../../src/senechal/maps/scale";
import type { ImportedMap } from "../../../src/senechal/maps/types";

const line = { points: [{ x: 1, y: 2 }], vision: VisionBlock.Complete, movement: true };
const map: ImportedMap = {
    name: "Carte",
    columns: 10,
    rows: 8,
    offset: { x: 1, y: 0.5 },
    image: undefined,
    imageName: undefined,
    walls: [line],
    doors: [{ ...line, closed: true, secret: false }],
    lights: [
        {
            position: { x: 3, y: 4 },
            bright: 2,
            dim: 1,
            colour: "#ffffff",
            opacity: 1,
            angle: 90,
            direction: 45,
            active: true,
        },
    ],
    warnings: [],
};

describe("scaleMap", () => {
    test("agrandit l'image, les murs, les portes et les lumières ensemble", () => {
        const scaled = scaleMap(map, 2);
        expect(scaled).toMatchObject({ columns: 20, rows: 16, offset: { x: 2, y: 1 } });
        expect(scaled.walls[0]!.points).toEqual([{ x: 2, y: 4 }]);
        expect(scaled.doors[0]).toMatchObject({ points: [{ x: 2, y: 4 }], closed: true });
        expect(scaled.lights[0]).toMatchObject({ position: { x: 6, y: 8 }, bright: 4, dim: 2, angle: 90 });
        // La carte d'origine n'est pas modifiée
        expect(map.walls[0]!.points).toEqual([{ x: 1, y: 2 }]);
    });
});

describe("getMapCells", () => {
    test("lit la taille en cases d'une carte .dd2vtt", () => {
        expect(getMapCells({ resolution: { map_size: { x: 58, y: 50 } } })).toEqual({ columns: 58, rows: 50 });
    });

    test.each([undefined, null, {}, { resolution: { map_size: { x: 0, y: 5 } } }, { resolution: { map_size: "58" } }])(
        "ignore une ressource sans taille valable : %j",
        (data) => {
            expect(getMapCells(data)).toBeUndefined();
        },
    );
});

describe("getImageName", () => {
    test("ajoute la taille en cases, sauf si elle est déjà là ou n'est pas entière", () => {
        expect(getImageName(map, "Grotte.png")).toBe("Grotte 10x8.png");
        expect(getImageName(map, "Grotte")).toBe("Grotte 10x8");
        expect(getImageName(map, "Grotte 30x40.png")).toBe("Grotte 30x40.png");
        expect(getImageName(scaleMap(map, 1.05), "Grotte.png")).toBe("Grotte.png");
    });
});
