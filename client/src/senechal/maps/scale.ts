import type { ImportedMap, MapPoint } from "./types";
import { isSizeValid, point, record } from "./values";

/** Carte agrandie ou réduite : l'image, les murs, les portes et les lumières gardent leurs positions relatives. */
export function scaleMap(map: ImportedMap, factor: number): ImportedMap {
    if (factor === 1) return map;
    const scale = (p: MapPoint): MapPoint => ({ x: p.x * factor, y: p.y * factor });
    return {
        ...map,
        columns: map.columns * factor,
        rows: map.rows * factor,
        offset: scale(map.offset),
        walls: map.walls.map((wall) => ({ ...wall, points: wall.points.map((p) => scale(p)) })),
        doors: map.doors.map((door) => ({ ...door, points: door.points.map((p) => scale(p)) })),
        lights: map.lights.map((light) => ({
            ...light,
            position: scale(light.position),
            bright: light.bright * factor,
            dim: light.dim * factor,
        })),
    };
}

/** Dimensions en cases d'une carte .dd2vtt envoyée par le gestionnaire de ressources, si elles sont connues. */
export function getMapCells(data: unknown): { columns: number; rows: number } | undefined {
    const size = point(record(record(data).resolution).map_size);
    if (size === undefined || !isSizeValid(size.x, size.y)) return undefined;
    return { columns: size.x, rows: size.y };
}

/** Ajoute « 58x50 » au nom de l'image : PlanarAlly lui donne cette taille en cases quand on la glisse sur la partie. */
export function getImageName(map: ImportedMap, name: string): string {
    if (/\d+x\d+/.test(name) || !Number.isInteger(map.columns) || !Number.isInteger(map.rows)) return name;
    const dot = name.lastIndexOf(".");
    const end = dot > 0 ? dot : name.length;
    return `${name.slice(0, end)} ${map.columns}x${map.rows}${name.slice(end)}`;
}
