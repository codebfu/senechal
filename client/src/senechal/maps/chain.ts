import type { MapPoint, MapWall } from "./types";

function key(point: MapPoint, wall: MapWall): string {
    return `${point.x.toFixed(3)};${point.y.toFixed(3)};${wall.vision};${wall.movement}`;
}

/**
 * Relie bout à bout les segments de même nature : Foundry enregistre un mur par segment, et une forme par segment
 * alourdirait la partie. Les croisements (plus de deux segments au même point) ne sont pas reliés.
 */
export function chainWalls(segments: MapWall[]): MapWall[] {
    const byPoint = new Map<string, MapWall[]>();
    for (const segment of segments) {
        for (const end of [segment.points[0]!, segment.points.at(-1)!]) {
            const k = key(end, segment);
            byPoint.set(k, [...(byPoint.get(k) ?? []), segment]);
        }
    }

    const used = new Set<MapWall>();
    const chains: MapWall[] = [];
    for (const segment of segments) {
        if (used.has(segment)) continue;
        used.add(segment);
        let points = [...segment.points];
        // Prolonge la fin, puis le début (en retournant la ligne)
        for (let side = 0; side < 2; side++) {
            for (;;) {
                const k = key(points.at(-1)!, segment);
                const neighbours = byPoint.get(k)!;
                const next = neighbours.length === 2 ? neighbours.find((wall) => !used.has(wall)) : undefined;
                if (next === undefined) break;
                used.add(next);
                points.push(...(key(next.points[0]!, next) === k ? next.points : next.points.toReversed()).slice(1));
            }
            points = points.toReversed();
        }
        chains.push({ ...segment, points });
    }
    return chains;
}
