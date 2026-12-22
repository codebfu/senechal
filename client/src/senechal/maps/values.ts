import { MapImportError, type MapPoint } from "./types";

// Lecture prudente de fichiers externes

export type JsonRecord = Record<string, unknown>;

// Au-delà, le fichier est considéré comme erroné
const MAX_CELLS = 1000;

export function isRecord(value: unknown): value is JsonRecord {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function record(value: unknown): JsonRecord {
    return isRecord(value) ? value : {};
}

export function records(value: unknown): JsonRecord[] {
    return Array.isArray(value) ? value.filter((item) => isRecord(item)) : [];
}

export function num(value: unknown, fallback: number): number {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function text(value: unknown): string | undefined {
    return typeof value === "string" && value.length > 0 ? value : undefined;
}

export function point(value: unknown): MapPoint | undefined {
    if (!isRecord(value)) return undefined;
    const x = num(value.x, Number.NaN);
    const y = num(value.y, Number.NaN);
    return Number.isNaN(x) || Number.isNaN(y) ? undefined : { x, y };
}

export function isSizeValid(columns: number, rows: number): boolean {
    return columns > 0 && rows > 0 && columns <= MAX_CELLS && rows <= MAX_CELLS;
}

export function checkSize(columns: number, rows: number): void {
    if (!isSizeValid(columns, rows)) throw new MapImportError("size");
}
