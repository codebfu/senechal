// Correspondance des noms français d'AideDD avec le SRD 5.2.1 (traduction officielle), avec une table d'alias
// pour les écarts de traduction. Seuls des noms servent ici, aucun texte d'AideDD.

import { srd } from "@senechal/srd-data";

export function normalize(value: string): string {
    return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[’']/g, " ")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
}

/** Noms d'AideDD qui diffèrent de la traduction officielle du SRD. */
export const ALIASES: Record<string, Record<string, string>> = {
    spells: { "main de mage": "mage-hand" },
    equipment: {
        "sac d erudit": "scholars-pack",
        "focaliseur arcanique": "orb",
        "symbole sacre": "amulet",
        "sans armure": "",
    },
};

type Kind = "spells" | "equipment" | "feats" | "species" | "backgrounds" | "magicItems";

const indexes = new Map<Kind, Map<string, string>>();

function index(kind: Kind): Map<string, string> {
    let map = indexes.get(kind);
    if (map === undefined) {
        map = new Map();
        for (const entry of srd[kind] as { id: string; name: { fr: string | null; en: string | null } }[]) {
            if (entry.name.fr) map.set(normalize(entry.name.fr), entry.id);
        }
        for (const [alias, id] of Object.entries(ALIASES[kind] ?? {})) map.set(alias, id);
        indexes.set(kind, map);
    }
    return map;
}

/** Identifiant SRD d'après un nom français ; `undefined` si absent du SRD (contenu « à compléter »). */
export function findSrd(kind: Kind, name: string): string | undefined {
    const id = index(kind).get(normalize(name));
    return id === "" ? undefined : id;
}

export function srdName(kind: Kind, id: string): string {
    const entry = (srd[kind] as { id: string; name: { fr: string | null; en: string | null } }[]).find(
        (item) => item.id === id,
    );
    return entry?.name.fr ?? entry?.name.en ?? id;
}

/** Lignages : mots-clés du nom AideDD → identifiant du lignage dans le SRD. */
const LINEAGES: Record<string, Record<string, string>> = {
    goliath: {
        nuages: "giant-ancestry-clouds-jaunt",
        feu: "giant-ancestry-fires-burn",
        givre: "giant-ancestry-frosts-chill",
        collines: "giant-ancestry-hills-tumble",
        pierres: "giant-ancestry-stones-endurance",
        pierre: "giant-ancestry-stones-endurance",
        tempetes: "giant-ancestry-storms-thunder",
        tempete: "giant-ancestry-storms-thunder",
    },
    elf: { drow: "elven-lineage-drow", haut: "elven-lineage-high-elf", sylvestre: "elven-lineage-wood-elf" },
    gnome: {
        forets: "gnomish-lineage-forest-gnome",
        foret: "gnomish-lineage-forest-gnome",
        roches: "gnomish-lineage-rock-gnome",
        roche: "gnomish-lineage-rock-gnome",
    },
    tiefling: {
        abyssal: "fiendish-legacy-abyssal",
        chthonien: "fiendish-legacy-chthonic",
        infernal: "fiendish-legacy-infernal",
    },
    dragonborn: {
        noir: "draconic-ancestor-black",
        bleu: "draconic-ancestor-blue",
        airain: "draconic-ancestor-brass",
        bronze: "draconic-ancestor-bronze",
        cuivre: "draconic-ancestor-copper",
        or: "draconic-ancestor-gold",
        vert: "draconic-ancestor-green",
        rouge: "draconic-ancestor-red",
        argent: "draconic-ancestor-silver",
        blanc: "draconic-ancestor-white",
    },
};

export function findLineage(speciesId: string, name: string): string | undefined {
    const words = new Set(normalize(name).split(" "));
    for (const [keyword, id] of Object.entries(LINEAGES[speciesId] ?? {})) if (words.has(keyword)) return id;
    return undefined;
}

export function findSubclass(name: string): { classId: string; id: string } | undefined {
    const target = normalize(name);
    for (const subclass of srd.subclasses) {
        if (subclass.name.fr && normalize(subclass.name.fr) === target)
            return { classId: subclass.class, id: subclass.id };
    }
    return undefined;
}

/** Manifestations occultes du SRD (lignes de titre de la présentation de l'Occultiste) et leur niveau requis. */
export function findInvocation(name: string): { level: number } | undefined {
    const intro = srd.classes.find((klass) => klass.id === "warlock")?.intro.fr ?? [];
    const target = normalize(name);
    const index = intro.findIndex((line) => normalize(line.replace(/^\| /, "")) === target);
    if (index < 0) return undefined;
    const prerequisite = /Niveau d.Occultiste (\d+)\+/.exec(intro[index + 1] ?? "");
    return { level: prerequisite ? Number(prerequisite[1]) : 1 };
}
