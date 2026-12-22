import { MapImportError } from "./types";
import { text } from "./values";

const SIGNATURES: [signature: string, mime: string, extension: string][] = [
    ["\u0089PNG", "image/png", "png"],
    ["\u00FF\u00D8\u00FF", "image/jpeg", "jpg"],
    ["RIFF", "image/webp", "webp"],
];

/** Image en base64, avec ou sans en-tête « data: » ; le type est reconnu au contenu. */
export function decodeImage(value: unknown, name: string): File {
    const encoded = text(value);
    if (encoded === undefined) throw new MapImportError("no_image");
    let binary: string;
    try {
        binary = atob(encoded.replace(/^data:[^,]*,/, ""));
    } catch {
        throw new MapImportError("no_image");
    }
    const type = SIGNATURES.find(([signature]) => binary.startsWith(signature));
    if (type === undefined) throw new MapImportError("no_image");
    const bytes = Uint8Array.from(binary, (char) => char.codePointAt(0)!);
    return new File([bytes], `${name}.${type[2]}`, { type: type[1] });
}
