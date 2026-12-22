import { VisionBlock } from "../../game/systems/properties/types";

import { decodeImage } from "./image";
import { MapImportError, type ImportedMap, type MapDoor, type MapLight, type MapPoint, type MapWall } from "./types";
import { checkSize, num, point, record, records, text, type JsonRecord } from "./values";

// Format Universal VTT (.dd2vtt, .uvtt, .df2vtt) : JSON dont les coordonnées sont en cases, image en base64

function parseLight(light: JsonRecord, move: (p: MapPoint) => MapPoint): MapLight | undefined {
    const position = point(light.position);
    const range = num(light.range, 0);
    if (position === undefined || range <= 0) return undefined;
    // Couleur AARRGGBB ou RRGGBB
    const colour = (text(light.color) ?? "ffffff").replace("#", "");
    return {
        position: move(position),
        bright: range,
        dim: 0,
        colour: `#${colour.length === 8 ? colour.slice(2) : colour}`,
        opacity: Math.min(1, 0.05 * num(light.intensity, 1)),
        angle: 360,
        direction: 0,
        active: true,
    };
}

export function parseUniversalVtt(data: JsonRecord, name: string): ImportedMap {
    const resolution = record(data.resolution);
    const size = point(resolution.map_size);
    if (size === undefined) throw new MapImportError("size");
    checkSize(size.x, size.y);
    const origin = point(resolution.map_origin) ?? { x: 0, y: 0 };
    const move = (p: MapPoint): MapPoint => ({ x: p.x - origin.x, y: p.y - origin.y });

    const line = (value: unknown): MapPoint[] =>
        records(value)
            .map((item) => point(item))
            .filter((item) => item !== undefined)
            .map((item) => move(item));

    const lines = [data.line_of_sight, data.objects_line_of_sight].flatMap((value) =>
        Array.isArray(value) ? (value as unknown[]) : [],
    );
    const walls: MapWall[] = lines
        .map((value) => ({ points: line(value), vision: VisionBlock.Complete, movement: true }))
        .filter((wall) => wall.points.length > 1);

    const doors: MapDoor[] = records(data.portals)
        .map((portal) => ({
            points: line(portal.bounds),
            vision: VisionBlock.Behind,
            movement: true,
            closed: portal.closed !== false,
            secret: false,
        }))
        .filter((door) => door.points.length > 1);

    return {
        name,
        columns: size.x,
        rows: size.y,
        offset: { x: 0, y: 0 },
        image: decodeImage(data.image, name),
        imageName: undefined,
        walls,
        doors,
        lights: records(data.lights)
            .map((light) => parseLight(light, move))
            .filter((light) => light !== undefined),
        warnings: [],
    };
}
