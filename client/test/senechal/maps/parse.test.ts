import { describe, expect, test } from "vitest";

import { VisionBlock } from "../../../src/game/systems/properties/types";
import { chainWalls } from "../../../src/senechal/maps/chain";
import { parseMapFile } from "../../../src/senechal/maps/parse";
import type { ImportedMap, MapWall } from "../../../src/senechal/maps/types";

const PNG = btoa("\u0089PNG\r\n\u001A\n");

async function parse(data: unknown, name = "carte.dd2vtt"): Promise<ImportedMap> {
    const content = typeof data === "string" ? data : JSON.stringify(data);
    return parseMapFile(new File([content], name));
}

const uvtt = {
    format: 0.3,
    resolution: { map_origin: { x: 2, y: 1 }, map_size: { x: 10, y: 8 }, pixels_per_grid: 70 },
    line_of_sight: [
        [
            { x: 2, y: 1 },
            { x: 5, y: 1 },
            { x: 5, y: 4 },
        ],
        [{ x: 3, y: 3 }],
    ],
    objects_line_of_sight: [
        [
            { x: 6, y: 6 },
            { x: 7, y: 6 },
        ],
    ],
    portals: [
        {
            position: { x: 5, y: 5 },
            bounds: [
                { x: 5, y: 4 },
                { x: 5, y: 5 },
            ],
            closed: true,
        },
        {
            position: { x: 5, y: 7 },
            bounds: [
                { x: 5, y: 6 },
                { x: 5, y: 7 },
            ],
            closed: false,
        },
    ],
    lights: [{ position: { x: 4, y: 3 }, range: 4, intensity: 1, color: "ffeccd8b", shadows: true }],
    image: PNG,
};

describe("Universal VTT", () => {
    test("murs, portes et lumières, relatifs à l'origine de la carte", async () => {
        const map = await parse(uvtt, "Le donjon.v2.uvtt");
        expect(map).toMatchObject({ name: "Le donjon.v2", columns: 10, rows: 8, offset: { x: 0, y: 0 } });
        // La ligne d'un seul point est ignorée
        expect(map.walls).toHaveLength(2);
        expect(map.walls[0]!.points).toEqual([
            { x: 0, y: 0 },
            { x: 3, y: 0 },
            { x: 3, y: 3 },
        ]);
        expect(map.doors.map((door) => door.closed)).toEqual([true, false]);
        expect(map.lights).toMatchObject([{ position: { x: 2, y: 2 }, bright: 4, dim: 0, colour: "#eccd8b" }]);
        expect(map.image).toMatchObject({ name: "Le donjon.v2.png", type: "image/png" });
    });

    test("fichiers incomplets ou erronés", async () => {
        const { resolution, image } = uvtt;
        expect((await parse({ resolution, image })).walls).toEqual([]);
        await expect(parse({ resolution })).rejects.toThrow("no_image");
        await expect(parse({ resolution, image: btoa("texte") })).rejects.toThrow("no_image");
        await expect(parse({ resolution: {}, image })).rejects.toThrow("size");
        await expect(parse({ resolution: { map_size: { x: 1e9, y: 1 } }, image })).rejects.toThrow("size");
        await expect(parse("pas du JSON")).rejects.toThrow("invalid");
        await expect(parse({ autre: 1 })).rejects.toThrow("unknown_format");
    });
});

describe("scène Foundry", () => {
    // Marge de 0,25 × 1000 = 250 px, arrondie à 300
    const scene = {
        name: "Crypte",
        width: 1000,
        height: 1000,
        padding: 0.25,
        background: { src: "worlds/test/cartes/La%20crypte.webp?v=2", offsetX: 0, offsetY: 0 },
        grid: { type: 1, size: 100, distance: 5, units: "ft" },
        walls: [
            { c: [300, 300, 500, 300], move: 20, sight: 20, door: 0, ds: 0, dir: 0 },
            { c: [500, 500, 500, 300], move: 20, sight: 20, door: 0, ds: 0, dir: 1 },
            { c: [600, 300, 700, 300], move: 0, sight: 10, door: 0 },
            { c: [600, 400, 700, 400], move: 0, sight: 0, door: 0 },
            { c: [500, 500, 500, 600], move: 20, sight: 20, door: 1, ds: 1 },
            { c: [800, 500, 800, 600], move: 20, sight: 20, door: 2, ds: 2 },
        ],
        lights: [
            {
                x: 400,
                y: 400,
                rotation: 0,
                hidden: false,
                config: { dim: 40, bright: 20, color: "#ff9900", angle: 90 },
            },
            { x: 400, y: 400, hidden: true, config: { dim: 10, bright: 0 } },
        ],
    };

    test("version récente : marge retirée, murs reliés, portes et lumières", async () => {
        const map = await parse(scene, "fvtt-Scene-crypte.json");
        expect(map).toMatchObject({
            name: "Crypte",
            columns: 10,
            rows: 10,
            offset: { x: 0, y: 0 },
            image: undefined,
            imageName: "La crypte.webp",
            warnings: ["one_way"],
        });
        expect(map.walls).toHaveLength(2);
        expect(map.walls[0]).toMatchObject({ vision: VisionBlock.Complete, movement: true });
        expect(map.walls[0]!.points).toHaveLength(3);
        expect(map.walls[0]!.points).toEqual(
            expect.arrayContaining([
                { x: 0, y: 0 },
                { x: 2, y: 0 },
                { x: 2, y: 2 },
            ]),
        );
        expect(map.walls[1]).toMatchObject({ vision: VisionBlock.Behind, movement: false });
        expect(map.doors).toMatchObject([
            { closed: false, secret: false },
            { closed: true, secret: true },
        ]);
        expect(map.lights).toMatchObject([
            { position: { x: 1, y: 1 }, bright: 4, dim: 4, angle: 90, direction: 90, active: true },
            { bright: 0, dim: 2, active: false },
        ]);
    });

    test("Foundry 14 : niveaux et image incluse", async () => {
        const wall = { c: [0, 0, 100, 0], move: 20, sight: 20, door: 0 };
        const map = await parse(
            {
                name: "Tour",
                width: 500,
                height: 500,
                padding: 0,
                grid: { type: 1, size: 100, distance: 5 },
                initialLevel: "b",
                levels: [
                    { _id: "a", background: { src: "cave.jpg" } },
                    { _id: "b", background: { src: `data:image/png;base64,${PNG}` } },
                ],
                walls: [wall, { ...wall, levels: ["a"] }, { ...wall, c: [0, 100, 100, 100], levels: ["b"] }],
                lights: [],
            },
            "tour.json",
        );
        expect(map).toMatchObject({ columns: 5, rows: 5, imageName: undefined, warnings: ["levels"] });
        expect(map.image).toMatchObject({ name: "Tour.png", type: "image/png" });
        expect(map.walls).toHaveLength(2);
    });

    test("ancienne version : grille en pixels, image à la racine, décalage", async () => {
        const map = await parse(
            {
                name: "Ancienne",
                width: 700,
                height: 350,
                padding: 0,
                grid: 70,
                gridDistance: 5,
                gridType: 2,
                shiftX: 7,
                img: "cartes/a.jpg",
                walls: [{ c: [-7, 0, 63, 0], move: 1, sense: 1, door: 0 }],
                lights: [{ x: 63, y: 70, dim: 10, bright: 5, tintColor: "#112233" }],
            },
            "a.json",
        );
        expect(map).toMatchObject({ columns: 10, rows: 5, imageName: "a.jpg", warnings: ["hex"] });
        expect(map.offset.x).toBeCloseTo(0.9);
        expect(map.walls[0]!.points).toEqual([
            { x: 0, y: 0 },
            { x: 1, y: 0 },
        ]);
        expect(map.lights).toMatchObject([{ position: { x: 1, y: 1 }, bright: 1, dim: 1, colour: "#112233" }]);
    });
});

function segment(x1: number, y1: number, x2: number, y2: number, movement = true): MapWall {
    return {
        points: [
            { x: x1, y: y1 },
            { x: x2, y: y2 },
        ],
        vision: VisionBlock.Complete,
        movement,
    };
}

test("chainWalls : boucle fermée, croisement et natures différentes", () => {
    const square = chainWalls([segment(0, 0, 1, 0), segment(1, 1, 1, 0), segment(1, 1, 0, 1), segment(0, 0, 0, 1)]);
    expect(square).toHaveLength(1);
    expect(square[0]!.points).toHaveLength(5);
    expect(square[0]!.points[0]).toEqual(square[0]!.points.at(-1));
    // Trois murs au même point : aucun n'est relié
    expect(chainWalls([segment(0, 0, 1, 0), segment(1, 0, 2, 0), segment(1, 0, 1, 1)])).toHaveLength(3);
    expect(chainWalls([segment(0, 0, 1, 0), segment(1, 0, 2, 0, false)])).toHaveLength(2);
});
