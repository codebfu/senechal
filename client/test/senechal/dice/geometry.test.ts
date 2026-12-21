import { describe, expect, it } from "vitest";

// Maillages livrés avec PlanarAlly, lus tels quels
import diceScene from "../../../../server/static/all_dice.babylon?raw";
import {
    FACE_VALUES,
    analyseDie,
    applyMat,
    centerCorrection,
    d100Faces,
    dot,
    findSymmetry,
    matToQuat,
    multiply,
    rotate,
    type Vec3,
} from "../../../src/senechal/dice/geometry";

// Cube centré, 2 triangles par face, sommets dupliqués par face comme dans un maillage à faces plates
function cube(): { positions: number[]; indices: number[] } {
    const faces: Vec3[][] = [
        [
            [1, -1, -1],
            [1, 1, -1],
            [1, 1, 1],
            [1, -1, 1],
        ],
        [
            [-1, -1, -1],
            [-1, -1, 1],
            [-1, 1, 1],
            [-1, 1, -1],
        ],
        [
            [-1, 1, -1],
            [-1, 1, 1],
            [1, 1, 1],
            [1, 1, -1],
        ],
        [
            [-1, -1, -1],
            [1, -1, -1],
            [1, -1, 1],
            [-1, -1, 1],
        ],
        [
            [-1, -1, 1],
            [1, -1, 1],
            [1, 1, 1],
            [-1, 1, 1],
        ],
        [
            [-1, -1, -1],
            [-1, 1, -1],
            [1, 1, -1],
            [1, -1, -1],
        ],
    ];
    const positions: number[] = [];
    const indices: number[] = [];
    for (const face of faces) {
        const base = positions.length / 3;
        positions.push(...face.flat());
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    return { positions, indices };
}

// Octaèdre : 8 faces triangulaires
function octahedron(): { positions: number[]; indices: number[] } {
    const v: Vec3[] = [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1],
    ];
    const triangles = [
        [0, 2, 4],
        [2, 1, 4],
        [1, 3, 4],
        [3, 0, 4],
        [2, 0, 5],
        [1, 2, 5],
        [3, 1, 5],
        [0, 3, 5],
    ];
    const positions: number[] = [];
    const indices: number[] = [];
    for (const triangle of triangles) {
        const base = positions.length / 3;
        for (const i of triangle) positions.push(...v[i]!);
        indices.push(base, base + 1, base + 2);
    }
    return { positions, indices };
}

const close = (a: Vec3, b: Vec3): boolean => a.every((x, i) => Math.abs(x - b[i]!) < 1e-6);
const distance = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("géométrie des dés 3D (C2)", () => {
    it("regroupe les triangles en faces avec leur valeur", () => {
        const { positions, indices } = cube();
        const die = analyseDie(positions, indices, [6, 6, 1, 1, 2, 2, 5, 5, 3, 3, 4, 4]);
        expect(die.groups).toHaveLength(6);
        expect(die.vertices).toHaveLength(8);
        expect(die.groups.map((group) => group.value).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
        expect(die.triangleToGroup).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    });

    for (const [name, shape, faces] of [
        ["cube", cube(), 6],
        ["octaèdre", octahedron(), 8],
    ] as const) {
        it(`trouve une symétrie entre toutes les faces du ${name}`, () => {
            const { positions, indices } = shape;
            // Une valeur par face : 2 triangles par face pour le cube, 1 pour l'octaèdre
            const perFace = indices.length / 3 / faces;
            const values = Array.from({ length: indices.length / 3 }, (_, i) => Math.floor(i / perFace));
            const die = analyseDie(positions, indices, values);
            expect(die.groups).toHaveLength(faces);
            for (const from of die.groups) {
                for (const to of die.groups) {
                    const r = findSymmetry(die, from, to);
                    expect(r).toBeDefined();
                    expect(close(applyMat(r!, from.normal), to.normal)).toBe(true);
                    // Le quaternion fait la même rotation que la matrice
                    const q = matToQuat(r!);
                    for (const vertex of die.vertices) {
                        expect(close(rotate(q, vertex), applyMat(r!, vertex))).toBe(true);
                    }
                }
            }
        });
    }

    it("compose les rotations dans le bon ordre", () => {
        const quarterZ = matToQuat([0, -1, 0, 1, 0, 0, 0, 0, 1]);
        const quarterX = matToQuat([1, 0, 0, 0, 0, -1, 0, 1, 0]);
        const v: Vec3 = [1, 0, 0];
        // multiply(a, b) applique b puis a
        expect(close(rotate(multiply(quarterX, quarterZ), v), rotate(quarterX, rotate(quarterZ, v)))).toBe(true);
        expect(dot(rotate(quarterZ, v), [0, 1, 0])).toBeCloseTo(1);
    });

    it("décompose un d100 en dizaines et unités", () => {
        expect(d100Faces(100)).toEqual({ tens: 100, units: 10 });
        expect(d100Faces(7)).toEqual({ tens: 100, units: 7 });
        expect(d100Faces(30)).toEqual({ tens: 30, units: 10 });
        expect(d100Faces(99)).toEqual({ tens: 90, units: 9 });
    });
});

// Maillages livrés avec PlanarAlly (server/static/all_dice.babylon) : modélisés à la main, sommets dupliqués,
// d12 décalé par rapport à son origine, d10 irrégulier (jusqu'à 6 % du rayon d'écart à la symétrie).
describe("géométrie des vrais dés 3D (C2)", () => {
    const scene = JSON.parse(diceScene) as {
        meshes: { name: string; positions: number[]; indices: number[] }[];
    };
    const faces: Record<string, number> = { d4: 4, d6: 6, d8: 8, d10: 10, d12: 12, d20: 20, d100: 10 };

    for (const [name, count] of Object.entries(faces)) {
        it(`amène n'importe quelle face du ${name} à la place de n'importe quelle autre`, () => {
            const mesh = scene.meshes.find((candidate) => candidate.name === name)!;
            const die = analyseDie(mesh.positions, mesh.indices, FACE_VALUES[name]!);
            expect(die.groups).toHaveLength(count);
            const tolerance = die.radius * 0.1;
            // Sommets dans le repère du maillage
            const meshVertices = die.vertices.map((v) => v.map((x, i) => x + die.center[i]!) as Vec3);

            for (const from of die.groups) {
                for (const to of die.groups) {
                    const r = findSymmetry(die, from, to);
                    expect(r, `${name} : ${from.value} → ${to.value}`).toBeDefined();
                    expect(distance(applyMat(r!, from.centroid), to.centroid)).toBeLessThan(tolerance);
                    // Avec la translation de recentrage, le maillage retombe sur lui-même
                    const shift = centerCorrection(die, r!);
                    for (const vertex of meshVertices) {
                        const image = applyMat(r!, vertex).map((x, i) => x + shift[i]!) as Vec3;
                        expect(Math.min(...meshVertices.map((w) => distance(image, w)))).toBeLessThan(tolerance);
                    }
                }
            }
        });
    }
});
