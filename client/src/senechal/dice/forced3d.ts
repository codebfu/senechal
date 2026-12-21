// Sénéchal (C2) : animation 3D qui tombe sur les faces tirées par le serveur.
//
// 1. Le lancer est simulé en entier, sans affichage, en avançant la physique (Havok) pas à pas.
// 2. La face obtenue est lue comme le fait DiceThrower (rayon depuis le centre du dé).
// 3. Une symétrie du dé amène la face voulue à la place de la face obtenue : le dé, identique à lui-même par
//    cette rotation (autour de son centre), garde exactement la même trajectoire et la même silhouette.
// 4. La trajectoire enregistrée est rejouée à l'écran avec cette rotation appliquée au dé.
//
// Utilise des membres internes de DiceThrower (@planarally/dice 0.9) : meshMap, createDie, thresholds.

import { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { DiceThrower, DieOptions } from "@planarally/dice/3d";

import {
    FACE_VALUES,
    type DieGeometry,
    type Quat,
    type Vec3,
    analyseDie,
    centerCorrection,
    d100Faces,
    findSymmetry,
    matToQuat,
    multiply,
    rotate,
} from "./geometry";

interface ThrowerInternals {
    meshMap: Map<string, Mesh>;
    createDie(name: string, options?: DieOptions): Mesh;
    thresholds: { angular: number; linear: number };
    stableFrames: number;
    clearAfter: number;
}

interface PhysicsEngineInternals {
    _step(delta: number): void;
}

export interface ForcedDie {
    // Nom du maillage (d4, d6, d8, d10, d12, d20, d100)
    name: string;
    // Valeur de la face à montrer (pour le d100 des dizaines : 10 à 100)
    value: number;
}

const STEP = 1 / 60;
// Délai entre deux dés d'un même lancer, comme DiceThrower (50 ms)
const SPAWN_INTERVAL = 3;
const MAX_STEPS = 60 * 20;

const geometries = new Map<string, DieGeometry | undefined>();

function geometryOf(thrower: ThrowerInternals, name: string): DieGeometry | undefined {
    if (!geometries.has(name)) {
        const mesh = thrower.meshMap.get(name);
        const positions = mesh?.getVerticesData(VertexBuffer.PositionKind);
        const indices = mesh?.getIndices();
        const values = FACE_VALUES[name];
        geometries.set(name, positions && indices && values ? analyseDie(positions, indices, values) : undefined);
    }
    return geometries.get(name);
}

// Le d4 se lit sur la face du dessous, les autres sur celle du dessus
function pickVector(name: string): Vector3 {
    return name === "d4" ? new Vector3(0, -1, 0) : new Vector3(0, 1, 0);
}

const toQuat = (q: Quaternion): Quat => [q.x, q.y, q.z, q.w];
const close = (a: Vec3, b: Vec3, tolerance: number): boolean => a.every((x, i) => Math.abs(x - b[i]!) < tolerance);

interface SimulatedDie {
    die: ForcedDie;
    mesh: Mesh;
    spawnStep: number;
    positions: Vector3[];
    rotations: Quat[];
    stableFrames: number;
    settled: boolean;
}

// Triangle touché par le rayon de lecture, comme DiceThrower
function readFace(scene: DiceThrower["scene"], mesh: Mesh, name: string): number {
    mesh.computeWorldMatrix(true);
    const ray = new Ray(mesh.position, pickVector(name), 100);
    const pick = scene.pickWithRay(ray, (candidate) => candidate === mesh);
    if (pick?.hit !== true) throw new Error("Could not read the die face");
    return pick.faceId;
}

function disposePhysics(mesh: AbstractMesh): void {
    const body = mesh.physicsBody;
    body?.shape?.dispose();
    body?.dispose();
}

/**
 * Lance des dés 3D qui s'arrêtent sur les valeurs données.
 * Renvoie false, sans rien afficher, si ce n'est pas possible (dé sans maillage, dés qui ne s'arrêtent pas…).
 */
export async function throwForcedDice(
    diceThrower: DiceThrower,
    dice: ForcedDie[],
    defaults: DieOptions,
): Promise<boolean> {
    const thrower = diceThrower as unknown as ThrowerInternals;
    const scene = diceThrower.scene;
    const engine = scene.getPhysicsEngine() as unknown as PhysicsEngineInternals | null;
    if (dice.length === 0) return false;
    // Onglet masqué : le navigateur ne rend plus d'images, l'animation ne finirait qu'au retour sur l'onglet
    if (document.hidden) return false;
    if (engine === null || typeof engine._step !== "function") {
        console.warn("Forced 3D dice unavailable (no physics engine), falling back to 2D");
        return false;
    }
    if (dice.some((die) => geometryOf(thrower, die.name) === undefined)) {
        console.warn("Forced 3D dice unavailable (unknown die geometry), falling back to 2D");
        return false;
    }

    // 1. Simulation complète, synchrone : aucune image n'est rendue pendant ce temps
    const simulated: SimulatedDie[] = [];
    let step = 0;
    try {
        while (true) {
            const spawning = Math.floor(step / SPAWN_INTERVAL);
            if (step % SPAWN_INTERVAL === 0 && spawning < dice.length) {
                const die = dice[spawning]!;
                simulated.push({
                    die,
                    mesh: thrower.createDie(die.name, defaults),
                    spawnStep: step,
                    positions: [],
                    rotations: [],
                    stableFrames: 0,
                    settled: false,
                });
            }
            engine._step(STEP);
            for (const sim of simulated) {
                if (sim.settled) continue;
                const body = sim.mesh.physicsBody!;
                const angular = body.getAngularVelocity();
                const linear = body.getLinearVelocity();
                const still =
                    Math.max(Math.abs(angular.x), Math.abs(angular.y), Math.abs(angular.z)) <
                        thrower.thresholds.angular &&
                    Math.max(Math.abs(linear.x), Math.abs(linear.y), Math.abs(linear.z)) < thrower.thresholds.linear;
                sim.stableFrames = still ? sim.stableFrames + 1 : 0;
                sim.positions.push(sim.mesh.position.clone());
                sim.rotations.push(
                    toQuat(sim.mesh.rotationQuaternion ?? Quaternion.FromEulerVector(sim.mesh.rotation)),
                );
                if (sim.stableFrames >= thrower.stableFrames) sim.settled = true;
            }
            step++;
            if (simulated.length === dice.length && simulated.every((sim) => sim.settled)) break;
            if (step > MAX_STEPS) throw new Error("The dice did not settle");
        }

        for (const sim of simulated) disposePhysics(sim.mesh);

        // 2 et 3. Face obtenue, puis symétrie qui y amène la face voulue
        const offsets: Offset[] = [];
        for (const sim of simulated) {
            const geometry = geometryOf(thrower, sim.die.name)!;
            const landedFace = readFace(scene, sim.mesh, sim.die.name);
            const landed = geometry.groups[geometry.triangleToGroup[landedFace]!]!;
            const wanted = geometry.groups.find((group) => group.value === sim.die.value);
            if (wanted === undefined) throw new Error(`No face ${sim.die.value} on ${sim.die.name}`);
            const symmetry = findSymmetry(geometry, wanted, landed);
            if (symmetry === undefined) throw new Error(`No symmetry found on ${sim.die.name}`);
            const offset = matToQuat(symmetry);
            // La symétrie tourne autour du centre du dé, pas forcément autour de l'origine du maillage
            const { x: sx, y: sy, z: sz } = sim.mesh.scaling;
            if (Math.abs(sx - sy) > 1e-6 || Math.abs(sx - sz) > 1e-6) throw new Error("Non uniform die scaling");
            const shift = centerCorrection(geometry, symmetry).map((v) => v * sx) as Vec3;

            // Vérifie l'ordre de composition avec la convention de Babylon
            const final = sim.rotations.at(-1)!;
            const visual = multiply(final, offset);
            const target = rotate(final, landed.normal);
            if (!close(rotate(visual, wanted.normal), target, 1e-3)) throw new Error("Inconsistent die rotation");

            // Contrôle final dans Babylon : posé dans son orientation affichée, le dé doit montrer la valeur voulue
            const [x, y, z, w] = visual;
            sim.mesh.rotationQuaternion = new Quaternion(x, y, z, w);
            sim.mesh.position.copyFrom(visualPosition(sim.positions.at(-1)!, final, shift));
            const shown = FACE_VALUES[sim.die.name]![readFace(scene, sim.mesh, sim.die.name)];
            if (shown !== sim.die.value) throw new Error(`The die shows ${shown} instead of ${sim.die.value}`);
            offsets.push({ rotation: offset, shift });
        }

        // 4. Relecture de la trajectoire, sans physique
        for (const sim of simulated) sim.mesh.setEnabled(false);
        await replay(scene, simulated, offsets);
        setTimeout(() => {
            for (const sim of simulated) sim.mesh.dispose();
        }, thrower.clearAfter);
        return true;
    } catch (error) {
        console.warn("Forced 3D dice failed, falling back to 2D", error);
        for (const sim of simulated) {
            disposePhysics(sim.mesh);
            sim.mesh.dispose();
        }
        return false;
    }
}

// Symétrie appliquée à un dé : rotation dans le repère du maillage, et translation qui la recentre
interface Offset {
    rotation: Quat;
    shift: Vec3;
}

// Position affichée : celle de la simulation, décalée de la translation tournée avec le dé
function visualPosition(position: Vector3, rotation: Quat, shift: Vec3): Vector3 {
    const [x, y, z] = rotate(rotation, shift);
    return position.add(new Vector3(x, y, z));
}

function replay(scene: DiceThrower["scene"], simulated: SimulatedDie[], offsets: Offset[]): Promise<void> {
    // Pose affichée à chaque pas : celle de la simulation, précédée de la symétrie
    const visuals = simulated.map((sim, i) =>
        sim.rotations.map((rotation, step) => {
            const [x, y, z, w] = multiply(rotation, offsets[i]!.rotation);
            return {
                rotation: new Quaternion(x, y, z, w),
                position: visualPosition(sim.positions[step]!, rotation, offsets[i]!.shift),
            };
        }),
    );
    return new Promise((resolve) => {
        const start = performance.now();
        const observer = scene.onBeforeRenderObservable.add(() => {
            const frame = Math.floor((performance.now() - start) / 1000 / STEP);
            let finished = true;
            for (const [i, sim] of simulated.entries()) {
                const local = frame - sim.spawnStep;
                if (local < 0) {
                    finished = false;
                    continue;
                }
                const index = Math.min(local, sim.positions.length - 1);
                if (index < sim.positions.length - 1) finished = false;
                sim.mesh.position.copyFrom(visuals[i]![index]!.position);
                sim.mesh.rotationQuaternion = visuals[i]![index]!.rotation;
                sim.mesh.setEnabled(true);
            }
            if (finished) {
                scene.onBeforeRenderObservable.remove(observer);
                resolve();
            }
        });
    });
}

// Dés physiques à montrer pour un résultat du serveur ; undefined si un dé n'existe pas en 3D
export function diceForRoll(
    parts: readonly { die?: string; output?: readonly { roll: number; status?: string }[] }[],
): ForcedDie[] | undefined {
    const dice: ForcedDie[] = [];
    for (const part of parts) {
        if (part.die === undefined || part.output === undefined) continue;
        if (!(part.die in FACE_VALUES)) return undefined;
        // Un minimum / maximum ajoute la valeur imposée juste après le dé réellement obtenu : on saute cette valeur
        let skipNext = false;
        for (const roll of part.output) {
            if (skipNext) {
                skipNext = false;
                continue;
            }
            if (roll.status === "overridden") skipNext = true;
            if (part.die === "d100") {
                const { tens, units } = d100Faces(roll.roll);
                dice.push({ name: "d100", value: tens }, { name: "d10", value: units });
            } else {
                dice.push({ name: part.die, value: roll.roll });
            }
        }
    }
    return dice;
}
