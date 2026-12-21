// Lecture et réécriture du XML <creator> d'AideDD. Le fichier est plat (une balise par champ) : on le lit
// sans analyseur DOM, et on réécrit seulement le contenu des balises modifiées, pour que tout le reste
// (balises inconnues, ordre, espaces) soit conservé à l'identique.

const FIELD = /<([A-Za-z][\w.-]*)>([\s\S]*?)<\/\1>|<([A-Za-z][\w.-]*)\s*\/>/g;

export interface CreatorFile {
    version: string | null;
    fields: Map<string, string>;
    xml: string;
}

export function decode(value: string): string {
    return value
        .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");
}

/** Encodage comme AideDD : apostrophe en `&#039;`. */
export function encode(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function body(xml: string): { start: number; end: number } {
    const open = /<creator\b[^>]*>/.exec(xml);
    const close = xml.lastIndexOf("</creator>");
    if (open === null || close < 0)
        throw new Error("Ce fichier n'est pas un personnage AideDD (élément <creator> absent).");
    return { start: open.index + open[0].length, end: close };
}

export function parseCreator(xml: string): CreatorFile {
    const { start, end } = body(xml);
    const fields = new Map<string, string>();
    for (const match of xml.slice(start, end).matchAll(FIELD)) {
        const tag = match[1] ?? match[3]!;
        if (!fields.has(tag)) fields.set(tag, decode(match[2] ?? ""));
    }
    return { version: fields.get("version") ?? null, fields, xml };
}

/** Remplace le contenu des balises données ; une balise absente est ajoutée avant </creator>. */
export function updateCreator(xml: string, updates: ReadonlyMap<string, string>): string {
    const { start, end } = body(xml);
    const done = new Set<string>();
    let inner = xml
        .slice(start, end)
        .replace(FIELD, (whole, tag: string | undefined, _content: string | undefined, selfTag: string | undefined) => {
            const name = tag ?? selfTag!;
            const value = updates.get(name);
            if (value === undefined || done.has(name)) return whole;
            done.add(name);
            return `<${name}>${encode(value)}</${name}>`;
        });
    for (const [name, value] of updates) if (!done.has(name)) inner += `<${name}>${encode(value)}</${name}>\n`;
    return xml.slice(0, start) + inner + xml.slice(end);
}

/** Liste séparée par des virgules, en gardant les positions (les cases vides ont un sens chez AideDD). */
export function splitList(value: string | undefined): string[] {
    return value === undefined || value === "" ? [] : value.split(",").map((item) => item.trim());
}
