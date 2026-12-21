// Sénéchal (C2) : géométrie des dés 3D, pour amener une face choisie à la place de la face obtenue par la physique.
// Fonctions pures (sans Babylon), testées dans geometry.test.ts.

export type Vec3 = [number, number, number];
// Matrice 3 × 3 rangée par lignes, appliquée à des vecteurs colonnes
export type Mat3 = [number, number, number, number, number, number, number, number, number];
// Quaternion de Hamilton (x, y, z, w)
export type Quat = [number, number, number, number];

export interface FaceGroup {
    // Normale sortante, unitaire
    normal: Vec3;
    centroid: Vec3;
    // Sommets distincts de la face
    vertices: Vec3[];
    // Valeur inscrite sur la face
    value: number;
}

export interface DieGeometry {
    groups: FaceGroup[];
    // Pour chaque triangle du maillage, l'indice de sa face
    triangleToGroup: number[];
    // Sommets distincts du maillage, relatifs au centre
    vertices: Vec3[];
    // Centre du dé dans le repère du maillage ; normales, centres de faces et sommets lui sont relatifs
    center: Vec3;
    // Taille caractéristique, pour les tolérances
    radius: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
];
const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
const normalize = (a: Vec3): Vec3 => scale(a, 1 / length(a));
const distance = (a: Vec3, b: Vec3): number => length(sub(a, b));

function uniquePoints(points: Vec3[], tolerance: number): Vec3[] {
    const unique: Vec3[] = [];
    for (const point of points) {
        if (!unique.some((other) => distance(other, point) < tolerance)) unique.push(point);
    }
    return unique;
}

/**
 * Regroupe les triangles d'un maillage de dé en faces : une face par valeur inscrite.
 * `values[t]` est la valeur lue quand le triangle t est la face obtenue (table de @planarally/dice).
 *
 * Les sommets du maillage sont dupliqués de façon inégale (coutures de texture) : le centre du dé est la moyenne
 * des sommets distincts, qui peut ne pas être l'origine du maillage (cas du d12).
 */
export function analyseDie(positions: ArrayLike<number>, indices: ArrayLike<number>, values: number[]): DieGeometry {
    const point = (i: number): Vec3 => [positions[3 * i]!, positions[3 * i + 1]!, positions[3 * i + 2]!];
    const allPoints = Array.from({ length: positions.length / 3 }, (_, i) => point(i));
    const extent = Math.max(...allPoints.map((p) => length(p)));
    const distinct = uniquePoints(allPoints, extent * 1e-3);
    const center = scale(
        distinct.reduce((acc, p) => add(acc, p), [0, 0, 0] as Vec3),
        1 / distinct.length,
    );
    const radius = Math.max(...distinct.map((p) => distance(p, center)));
    const tolerance = radius * 1e-3;

    const groups: { normal: Vec3; points: Vec3[]; value: number }[] = [];
    const triangleToGroup: number[] = [];
    for (let t = 0; t < indices.length / 3; t++) {
        const [a, b, c] = [0, 1, 2].map((k) => sub(point(indices[3 * t + k]!), center)) as [Vec3, Vec3, Vec3];
        // Normale pondérée par l'aire, orientée vers l'extérieur (le dé est convexe)
        let normal = cross(sub(b, a), sub(c, a));
        if (dot(normal, add(add(a, b), c)) < 0) normal = scale(normal, -1);
        const value = values[t] ?? 0;
        let index = groups.findIndex((group) => group.value === value);
        if (index < 0) {
            index = groups.length;
            groups.push({ normal: [0, 0, 0], points: [], value });
        }
        const group = groups[index]!;
        group.normal = add(group.normal, normal);
        group.points.push(a, b, c);
        triangleToGroup.push(index);
    }
    return {
        groups: groups.map((group) => {
            const vertices = uniquePoints(group.points, tolerance);
            const centroid = scale(
                vertices.reduce((acc, p) => add(acc, p), [0, 0, 0] as Vec3),
                1 / vertices.length,
            );
            return { normal: normalize(group.normal), centroid, vertices, value: group.value };
        }),
        triangleToGroup,
        vertices: distinct.map((p) => sub(p, center)),
        center,
        radius,
    };
}

export function applyMat(m: Mat3, v: Vec3): Vec3 {
    return [
        m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
        m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
        m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
    ];
}

const SYMMETRY_TOLERANCE = 0.1;

// Translation qui accompagne une rotation autour du centre du dé, pour un maillage dont l'origine n'est pas au centre :
// x ↦ R·(x − c) + c = R·x + (c − R·c)
export function centerCorrection(die: DieGeometry, rotation: Mat3): Vec3 {
    return sub(die.center, applyMat(rotation, die.center));
}

// Repère orthonormé (x dans le plan de la face, z = normale)
function frame(normal: Vec3, towards: Vec3): [Vec3, Vec3, Vec3] {
    const x = normalize(sub(towards, scale(normal, dot(towards, normal))));
    return [x, cross(normal, x), normal];
}

/**
 * Cherche une rotation qui laisse le dé inchangé (symétrie) et amène la face `from` à la place de la face `to`.
 * Renvoie la matrice de rotation, ou undefined si aucune symétrie ne convient.
 */
export function findSymmetry(die: DieGeometry, from: FaceGroup, to: FaceGroup): Mat3 | undefined {
    // Les maillages modélisés à la main ne sont pas parfaitement réguliers : les faces du d10 sont tournées de 69°
    // au lieu de 72°, soit environ 5 % d'écart. 10 % reste très inférieur à la distance entre deux sommets
    // distincts (plus de 60 % du rayon) : pas de confusion possible.
    const tolerance = die.radius * SYMMETRY_TOLERANCE;
    const a = frame(from.normal, sub(from.vertices[0]!, from.centroid));
    for (const vertex of to.vertices) {
        const b = frame(to.normal, sub(vertex, to.centroid));
        // R = B · Aᵀ : envoie chaque vecteur du repère A sur celui du repère B
        const r = [0, 1, 2].flatMap((i) =>
            [0, 1, 2].map((j) => b[0][i]! * a[0][j]! + b[1][i]! * a[1][j]! + b[2][i]! * a[2][j]!),
        ) as Mat3;
        const isSymmetry = die.vertices.every((v) => {
            const image = applyMat(r, v);
            return die.vertices.some((w) => distance(image, w) < tolerance);
        });
        if (isSymmetry) return r;
    }
    return undefined;
}

// Quaternion d'une matrice de rotation (convention vecteurs colonnes)
export function matToQuat(m: Mat3): Quat {
    const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = m;
    const trace = m00 + m11 + m22;
    if (trace > 0) {
        const s = 0.5 / Math.sqrt(trace + 1);
        return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s];
    }
    if (m00 > m11 && m00 > m22) {
        const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
        return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
    }
    if (m11 > m22) {
        const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
        return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s];
    }
    const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
    return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}

// Rotation d'un vecteur par un quaternion de Hamilton
export function rotate(q: Quat, v: Vec3): Vec3 {
    const [x, y, z, w] = q;
    const u: Vec3 = [x, y, z];
    const t = scale(cross(u, v), 2);
    return add(add(v, scale(t, w)), cross(u, t));
}

// Produit de Hamilton : appliquer b puis a
export function multiply(a: Quat, b: Quat): Quat {
    const [ax, ay, az, aw] = a;
    const [bx, by, bz, bw] = b;
    return [
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
        aw * bw - ax * bx - ay * by - az * bz,
    ];
}

/**
 * Valeurs des faces des dés 3D de PlanarAlly, par triangle du maillage (all_dice.babylon).
 * Reprise de @planarally/dice 0.9 (systems/dx/3d.js, licence MIT), qui ne l'exporte pas.
 */
export const FACE_VALUES: Record<string, number[]> = {
    d4: [4, 3, 1, 2],
    d6: [6, 2, 1, 5, 3, 4, 6, 2, 1, 5, 3, 4],
    d8: [1, 7, 8, 2, 3, 5, 6, 4],
    d10: [5, 9, 1, 7, 3, 4, 10, 8, 2, 6, 5, 9, 1, 7, 3, 4, 10, 8, 2, 6],
    d12: [
        1, 4, 2, 5, 6, 3, 12, 9, 11, 8, 7, 10, 1, 1, 4, 4, 2, 2, 5, 5, 6, 6, 3, 3, 12, 12, 9, 9, 11, 11, 8, 8, 7, 7, 10,
        10,
    ],
    d20: [6, 9, 16, 3, 19, 11, 14, 8, 17, 1, 4, 20, 10, 7, 13, 18, 2, 12, 15, 5],
    d100: [50, 90, 10, 70, 30, 40, 100, 80, 20, 60, 50, 90, 10, 70, 30, 40, 100, 80, 20, 60],
};

// Faces à montrer pour un d100 : dizaines (10 à 100, 100 = « 00 ») et unités (1 à 10, 10 = « 0 »)
export function d100Faces(value: number): { tens: number; units: number } {
    const units = value % 10;
    const tens = value - units;
    return { tens: tens === 0 || tens === 100 ? 100 : tens, units: units === 0 ? 10 : units };
}
