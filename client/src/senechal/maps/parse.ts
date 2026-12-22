import { parseFoundryScene } from "./foundry";
import { MapImportError, type ImportedMap } from "./types";
import { parseUniversalVtt } from "./uvtt";
import { isRecord } from "./values";

const UVTT_EXTENSIONS = [".dd2vtt", ".uvtt", ".df2vtt"];
export const MAP_EXTENSIONS = [...UVTT_EXTENSIONS, ".json"];

export function isMapFile(file: File): boolean {
    const name = file.name.toLowerCase();
    return MAP_EXTENSIONS.some((extension) => name.endsWith(extension));
}

/** Lit une carte Universal VTT ou une scène Foundry ; le format est reconnu au contenu. */
export async function parseMapFile(file: File): Promise<ImportedMap> {
    let data: unknown;
    try {
        data = JSON.parse(await file.text());
    } catch {
        throw new MapImportError("invalid");
    }
    if (!isRecord(data)) throw new MapImportError("invalid");

    const name = file.name.replace(/\.[^.]+$/, "");
    if (isRecord(data.resolution)) return parseUniversalVtt(data, name);
    if ("width" in data && "height" in data && ("walls" in data || "grid" in data)) {
        return parseFoundryScene(data, name);
    }
    throw new MapImportError("unknown_format");
}
