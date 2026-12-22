import { VisionBlock } from "../../game/systems/properties/types";

import { chainWalls } from "./chain";
import { decodeImage } from "./image";
import type { ImportedMap, MapDoor, MapLight, MapPoint, MapWall, MapWarning } from "./types";
import { checkSize, num, record, records, text, type JsonRecord } from "./values";

// Scène Foundry VTT exportée en JSON (« Export Data »). Les coordonnées sont en pixels et comprennent la marge
// (padding) autour de l'image. Le fichier contient soit l'image (« data: »), soit seulement son chemin.

// Valeurs de Foundry : 10 (2 dans les anciennes versions) laisse voir l'obstacle, mais pas ce qui est derrière
function visionBlock(value: number): VisionBlock {
    if (value === 0) return VisionBlock.No;
    return value === 10 || value === 2 ? VisionBlock.Behind : VisionBlock.Complete;
}

function fileName(path: string | undefined): string | undefined {
    const name = path?.split(/[?#]/)[0]!.split("/").pop();
    if (name === undefined || name === "") return undefined;
    try {
        return decodeURIComponent(name);
    } catch {
        return name;
    }
}

// Module positif, pour les décalages négatifs
function modulo(value: number, size: number): number {
    return ((value % size) + size) % size;
}

export function parseFoundryScene(data: JsonRecord, fallbackName: string): ImportedMap {
    // La grille est un objet depuis Foundry 10, un nombre de pixels avant
    const grid = record(data.grid);
    const size = num(grid.size, num(data.grid, 100));
    const distance = num(grid.distance, num(data.gridDistance, 5)) || 5;
    const gridType = num(grid.type, num(data.gridType, 1));
    const width = num(data.width, 0);
    const height = num(data.height, 0);
    checkSize(width / size, height / size);

    // Depuis Foundry 14, une scène a des niveaux, chacun avec son fond : seul le niveau de départ est importé
    const levels = records(data.levels);
    const level = levels.find((item) => item._id === data.initialLevel) ?? levels[0];
    // Un mur ou une lumière sans niveau précisé existe sur tous les niveaux
    const onLevel = (item: JsonRecord): boolean =>
        level === undefined ||
        !Array.isArray(item.levels) ||
        item.levels.length === 0 ||
        item.levels.includes(level._id);

    const background = record(level?.background ?? data.background);
    const padding = num(data.padding, 0.25);
    const left = Math.ceil((padding * width) / size) * size - num(background.offsetX, num(data.shiftX, 0));
    const top = Math.ceil((padding * height) / size) * size - num(background.offsetY, num(data.shiftY, 0));
    const cell = (x: number, y: number): MapPoint => ({ x: (x - left) / size, y: (y - top) / size });

    const warnings = new Set<MapWarning>();
    if (gridType > 1) warnings.add("hex");
    if (levels.length > 1) warnings.add("levels");

    const walls: MapWall[] = [];
    const doors: MapDoor[] = [];
    for (const wall of records(data.walls).filter((item) => onLevel(item))) {
        const c = Array.isArray(wall.c) ? wall.c.map((value) => num(value, Number.NaN)) : [];
        if (c.length !== 4 || c.some((value) => Number.isNaN(value))) continue;
        const points = [cell(c[0]!, c[1]!), cell(c[2]!, c[3]!)];
        const vision = visionBlock(num(wall.sight, num(wall.sense, 20)));
        const movement = num(wall.move, 20) !== 0;
        if (num(wall.dir, 0) !== 0) warnings.add("one_way");

        const door = num(wall.door, 0);
        if (door > 0) {
            // ds : 0 fermée, 1 ouverte, 2 verrouillée
            doors.push({ points, vision, movement, closed: num(wall.ds, 0) !== 1, secret: door === 2 });
        } else if (vision !== VisionBlock.No || movement) {
            walls.push({ points, vision, movement });
        }
    }

    const lights: MapLight[] = [];
    for (const light of records(data.lights).filter((item) => onLevel(item))) {
        // Réglages dans « config » depuis Foundry 9, à la racine avant
        const config = { ...light, ...record(light.config) };
        const bright = Math.max(0, num(config.bright, 0)) / distance;
        const reach = Math.max(bright, num(config.dim, 0) / distance);
        if (reach <= 0) continue;
        lights.push({
            position: cell(num(light.x, 0), num(light.y, 0)),
            bright,
            dim: reach - bright,
            colour: text(config.color) ?? text(config.tintColor) ?? "#ffffff",
            opacity: Math.min(1, 0.2 * num(config.alpha, num(config.tintAlpha, 0.5))),
            angle: num(config.angle, 360) || 360,
            // Foundry compte depuis le bas, PlanarAlly depuis la droite, dans le sens horaire tous les deux
            direction: modulo(num(config.rotation, 0) + 90, 360),
            active: light.hidden !== true,
        });
    }

    const name = text(data.name) ?? fallbackName;
    const source = text(background.src) ?? text(data.img);
    const embedded = source?.startsWith("data:") === true;
    return {
        name,
        columns: width / size,
        rows: height / size,
        offset: { x: modulo(left, size) / size, y: modulo(top, size) / size },
        image: embedded ? decodeImage(source, name) : undefined,
        imageName: embedded ? undefined : fileName(source),
        walls: chainWalls(walls),
        doors,
        lights,
        warnings: [...warnings],
    };
}
