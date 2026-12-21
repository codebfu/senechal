// Conversion du contenu du SRD 5.2.1 en entrées de compendium (markdown en français, anglais en secours).

import type { CompendiumEntry, CompendiumView } from "@planarally/mod-api";
import {
    ATTRIBUTION_FR,
    type CharacterClass,
    type Condition,
    type Equipment,
    type Feat,
    type Feature,
    type MagicItem,
    type Monster,
    type MonsterAction,
    type Origin,
    type Paragraphs,
    type RulesSection,
    type Spell,
    type Text,
    label,
    srd,
} from "@senechal/srd-data";

export const TAG = "senechal.srd-2024";
export const SYSTEM = TAG;

const terms = srd.terms;

function paragraphs(text: Paragraphs | { fr: string[] | null }): string[] {
    return text.fr ?? ("en" in text ? (text.en ?? []) : []);
}

/** Les lignes de tableau extraites du PDF commencent par « | » : on les garde lignes à lignes, sans syntaxe de table. */
function markdown(lines: readonly string[]): string {
    const blocks: string[] = [];
    let table: string[] = [];
    const flush = (): void => {
        if (table.length > 0) blocks.push(table.join("  \n"));
        table = [];
    };
    for (const line of lines) {
        if (line.startsWith("| ")) table.push(escapeLine(line.slice(2)));
        else {
            flush();
            blocks.push(line);
        }
    }
    flush();
    return blocks.join("\n\n");
}

// Évite qu'une ligne commençant par « 1. » ou « - » devienne une liste par accident.
function escapeLine(line: string): string {
    return line.replace(/^(\d+)\. /, "$1\\. ").replace(/^([-+*]) /, "\\$1 ");
}

function text(value: Text | null | undefined): string {
    return label(value ?? null) ?? "";
}

const ORDINAL = (level: number): string => (level === 1 ? "1er" : `${level}e`);

// --- Sorts ---------------------------------------------------------------------------------------------------------

function spellEntry(spell: Spell): CompendiumEntry<Spell> {
    const school = terms.schools[spell.school] ?? spell.school;
    const classes = spell.classes.map((id) => terms.classes[id] ?? id);
    const level = spell.level === 0 ? "Sorts mineurs" : `Niveau ${spell.level}`;
    const subtitle = spell.level === 0 ? `${school} mineure` : `${school} du ${ORDINAL(spell.level)} niveau`;
    const lines = [
        `*${subtitle} (${classes.join(", ")})*`,
        [
            `**Temps d'incantation :** ${text(spell.castingTime)}`,
            `**Portée :** ${text(spell.range)}`,
            `**Composantes :** ${text(spell.componentsText)}`,
            `**Durée :** ${text(spell.duration)}`,
        ].join("  \n"),
        markdown(paragraphs(spell.description)),
    ];
    const higher = text(spell.higherLevel);
    if (higher)
        lines.push(
            `***${spell.level === 0 ? "Amélioration de sort mineur" : "Emplacement de niveau supérieur"}.*** ${higher}`,
        );
    return {
        id: `spell.${spell.id}`,
        name: text(spell.name),
        body: lines.join("\n\n"),
        schema: { system: SYSTEM, kind: "spell", data: spell },
        path: ["Sorts", level],
        group: { École: school, Classe: classes.join(", ") },
        aliases: [spell.name.en ?? "", ...classes].filter(Boolean),
    };
}

// --- Créatures -----------------------------------------------------------------------------------------------------

const ABILITY_ORDER = ["str", "dex", "con", "int", "wis", "cha"] as const;
const FIELD_ORDER = [
    "CA",
    "Pv",
    "Vitesse",
    "Compétences",
    "Vulnérabilités",
    "Résistances",
    "Immunités",
    "Équipement",
    "Sens",
    "Langues",
    "FP",
];

function signed(value: number): string {
    return value >= 0 ? `+${value}` : `−${-value}`;
}

function abilityTable(monster: Monster): string {
    const header = ABILITY_ORDER.map((id) => terms.abilityAbbreviations[id]);
    const cells = ABILITY_ORDER.map((id) => {
        const score = monster.abilities[id];
        const mod = Math.floor((score - 10) / 2);
        const save = monster.saves?.[id] ?? mod;
        return `${score} (${signed(mod)} / JS ${signed(save)})`;
    });
    return [`| ${header.join(" | ")} |`, `|${header.map(() => " :-: ").join("|")}|`, `| ${cells.join(" | ")} |`].join(
        "\n",
    );
}

function actions(title: string, list: readonly MonsterAction[] | undefined, intro?: Text): string[] {
    if (list === undefined || list.length === 0) return [];
    const lines = [`### ${title}`];
    if (intro) lines.push(text(intro));
    for (const action of list) {
        const name = text(action.name);
        const body = text(action.text);
        lines.push(name ? `***${name}.*** ${body}` : body);
    }
    return lines;
}

function creatureType(monster: Monster): string {
    if (monster.type.startsWith("swarm")) return "Nuées";
    return terms.creatureTypes[monster.type] ?? monster.type;
}

function crLabel(cr: number): string {
    return cr === 0.125 ? "1/8" : cr === 0.25 ? "1/4" : cr === 0.5 ? "1/2" : String(cr);
}

function monsterEntry(monster: Monster): CompendiumEntry<Monster> {
    const fields = FIELD_ORDER.filter((key) => monster.fields[key] !== undefined).map(
        (key) => `**${key}** ${monster.fields[key]}`,
    );
    const lines = [
        `*${text(monster.typeLine)}*`,
        fields.join("  \n"),
        abilityTable(monster),
        ...actions("Traits", monster.sections.traits),
        ...actions("Actions", monster.sections.actions),
        ...actions("Actions bonus", monster.sections.bonusActions),
        ...actions("Réactions", monster.sections.reactions),
        ...actions("Actions légendaires", monster.sections.legendaryActions, monster.sections.legendaryActionsIntro),
    ];
    return {
        id: `monster.${monster.id}`,
        name: text(monster.name),
        body: lines.filter(Boolean).join("\n\n"),
        schema: { system: SYSTEM, kind: "monster", data: monster },
        path: ["Créatures", creatureType(monster)],
        group: { FP: crLabel(monster.cr) },
        aliases: [monster.name.en ?? ""].filter(Boolean),
    };
}

// --- Objets ----------------------------------------------------------------------------------------------------------

const ITEM_CATEGORIES: Record<string, string> = {
    "wondrous-items": "Objets merveilleux",
    weapons: "Armes",
    armor: "Armures",
    potions: "Potions",
    rings: "Anneaux",
    wands: "Baguettes",
    staffs: "Bâtons",
    rods: "Sceptres",
    scrolls: "Parchemins",
};

const RARITIES: [RegExp, string][] = [
    [/^Common/, "Courant"],
    [/^Uncommon/, "Peu courant"],
    [/^Rare/, "Rare"],
    [/^Very Rare/, "Très rare"],
    [/^Legendary/, "Légendaire"],
    [/^Artifact/, "Artefact"],
];

export function rarity(value: string | null): string {
    if (value === null || value.includes(" or ") || value === "Rarity Varies") return "Variable";
    return RARITIES.find(([pattern]) => pattern.test(value))?.[1] ?? "Variable";
}

function magicItemEntry(item: MagicItem): CompendiumEntry<MagicItem> {
    const category = ITEM_CATEGORIES[item.category] ?? "Objets merveilleux";
    return {
        id: `magic-item.${item.id}`,
        name: text(item.name),
        body: [`*${text(item.subtitle)}*`, markdown(paragraphs(item.description))]
            .filter((line) => line !== "**")
            .join("\n\n"),
        schema: { system: SYSTEM, kind: "magic-item", data: item },
        path: ["Objets magiques", category],
        group: { Rareté: rarity(item.rarity), Harmonisation: item.attunement ? "Oui" : "Non" },
        aliases: [item.name.en ?? ""].filter(Boolean),
    };
}

const COINS: Record<Equipment["cost"]["unit"], string> = { cp: "pc", sp: "pa", ep: "pe", gp: "po", pp: "pp" };

function equipmentCategory(item: Equipment): string {
    const categories = item.categories;
    if (categories.some((category) => category.endsWith("weapons"))) return "Armes";
    if (categories.includes("armor")) return "Armures";
    if (categories.includes("ammunition")) return "Munitions";
    if (
        categories.some(
            (category) =>
                category.endsWith("tools") || category === "gaming-sets" || category === "musical-instruments",
        )
    )
        return "Outils";
    if (categories.some((category) => category.endsWith("foci"))) return "Focaliseurs";
    return "Matériel d'aventurier";
}

function weight(kg: number | null): string | null {
    // 5e-database exprime le poids en livres ; le SRD français arrondit à 1 lb = 0,5 kg.
    return kg === null ? null : `${String(kg / 2).replace(".", ",")} kg`;
}

function equipmentEntry(item: Equipment): CompendiumEntry<Equipment> {
    const lines: string[] = [];
    lines.push(`**Prix :** ${item.cost.quantity} ${COINS[item.cost.unit]}`);
    const w = weight(item.weight);
    if (w) lines.push(`**Poids :** ${w}`);
    if (item.damage) {
        const type = terms.damageTypes[item.damage.damage_type.index] ?? item.damage.damage_type.index;
        lines.push(`**Dégâts :** ${item.damage.damage_dice} ${type}`);
    }
    if (item.properties.length > 0) {
        const properties = item.properties.map((id) => terms.weaponProperties[id] ?? id);
        lines.push(`**Propriétés :** ${properties.join(", ")}`);
    }
    if (item.mastery) lines.push(`**Botte :** ${terms.weaponMasteries[item.mastery] ?? item.mastery}`);
    if (item.armorClass) {
        const dex = item.armorClass.dex_bonus
            ? ` + modificateur de Dex${item.armorClass.max_bonus ? ` (max ${item.armorClass.max_bonus})` : ""}`
            : "";
        lines.push(`**CA :** ${item.armorClass.base}${dex}`);
    }
    if (item.strMinimum) lines.push(`**Force :** ${item.strMinimum}`);
    if (item.stealthDisadvantage) lines.push("**Discrétion :** désavantage");
    const description = text(item.description);
    return {
        id: `equipment.${item.id}`,
        name: text(item.name),
        body: [lines.join("  \n"), description].filter(Boolean).join("\n\n"),
        schema: { system: SYSTEM, kind: "equipment", data: item },
        path: ["Équipement", equipmentCategory(item)],
        aliases: [item.name.en ?? ""].filter(Boolean),
    };
}

// --- Personnages ---------------------------------------------------------------------------------------------------

function classEntry(klass: CharacterClass): CompendiumEntry<CharacterClass> {
    const name = text(klass.name);
    const features = srd.features.filter((feature) => feature.class === klass.id && feature.subclass === null);
    const subclasses = srd.subclasses.filter((subclass) => subclass.class === klass.id);
    const lines = [
        markdown(paragraphs(klass.intro)),
        "### Aptitudes",
        features
            .map(
                (feature) =>
                    `- Niveau ${feature.level} : [${text(feature.name)}](compendium:${TAG}/feature.${feature.id})`,
            )
            .join("\n"),
    ];
    if (subclasses.length > 0) {
        lines.push(
            "### Sous-classes",
            subclasses
                .map((subclass) => `- [${text(subclass.name)}](compendium:${TAG}/subclass.${subclass.id})`)
                .join("\n"),
        );
    }
    return {
        id: `class.${klass.id}`,
        name,
        body: lines.join("\n\n"),
        schema: { system: SYSTEM, kind: "class", data: klass },
        path: ["Classes", name],
        aliases: [klass.name.en ?? ""].filter(Boolean),
    };
}

function subclassEntry(subclass: (typeof srd.subclasses)[number]): CompendiumEntry {
    const className = terms.classes[subclass.class] ?? subclass.class;
    const features = srd.features.filter((feature) => feature.subclass === subclass.id);
    return {
        id: `subclass.${subclass.id}`,
        name: text(subclass.name),
        body: [
            markdown(paragraphs(subclass.intro)),
            features
                .map(
                    (feature) =>
                        `- Niveau ${feature.level} : [${text(feature.name)}](compendium:${TAG}/feature.${feature.id})`,
                )
                .join("\n"),
        ]
            .filter(Boolean)
            .join("\n\n"),
        schema: { system: SYSTEM, kind: "subclass", data: subclass },
        path: ["Classes", className],
        aliases: [subclass.name.en ?? ""].filter(Boolean),
    };
}

function featureEntry(feature: Feature): CompendiumEntry<Feature> {
    const className = terms.classes[feature.class] ?? feature.class;
    const owner = feature.subclass ? (terms.subclasses[feature.subclass] ?? feature.subclass) : className;
    return {
        id: `feature.${feature.id}`,
        name: text(feature.name),
        body: [`*${owner}, niveau ${feature.level}*`, markdown(paragraphs(feature.description))].join("\n\n"),
        schema: { system: SYSTEM, kind: "feature", data: feature },
        path: ["Classes", className, feature.subclass ? owner : "Aptitudes"],
        group: { Niveau: String(feature.level).padStart(2, "0") },
        aliases: [feature.name.en ?? ""].filter(Boolean),
    };
}

function featEntry(feat: Feat): CompendiumEntry<Feat> {
    return {
        id: `feat.${feat.id}`,
        name: text(feat.name),
        body: markdown(paragraphs(feat.description)),
        schema: { system: SYSTEM, kind: "feat", data: feat },
        path: ["Dons"],
        aliases: [feat.name.en ?? ""].filter(Boolean),
    };
}

function originEntry(kind: "species" | "background", origin: Origin, folder: string[]): CompendiumEntry<Origin> {
    return {
        id: `${kind}.${origin.id}`,
        name: text(origin.name),
        body: markdown(paragraphs(origin.description ?? { fr: null })) || "*Description non disponible en français.*",
        schema: { system: SYSTEM, kind, data: origin },
        path: folder,
        aliases: [origin.name.en ?? ""].filter(Boolean),
    };
}

function conditionEntry(condition: Condition): CompendiumEntry<Condition> {
    return {
        id: `condition.${condition.id}`,
        name: text(condition.name),
        body: markdown(paragraphs(condition.description)),
        schema: { system: SYSTEM, kind: "condition", data: condition },
        path: ["Règles", "États"],
        aliases: [condition.name.en ?? ""].filter(Boolean),
    };
}

// --- Chapitres de règles -------------------------------------------------------------------------------------------

/** Chapitres repris tels quels ; les chapitres de contenu (sorts, monstres…) sont déjà couverts entrée par entrée. */
const RULE_CHAPTERS = [
    "how-to-play",
    "character-creation",
    "spells-rules",
    "rules-glossary",
    "gameplay-toolbox",
    "magic-items-rules",
    "monsters-rules",
    "equipment",
];

function slug(value: string): string {
    return value
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

/** Découpe un chapitre : une entrée par titre de niveau 2 (niveau 4 dans le glossaire), les sous-titres en markdown. */
export function ruleEntries(chapterId: string, sections: readonly RulesSection[]): CompendiumEntry[] {
    const chapter = sections.find((section) => section.level === 1)?.title ?? chapterId;
    const split = chapterId === "rules-glossary" ? 4 : 2;
    const entries: { title: string; lines: string[] }[] = [];
    const used = new Set<string>();
    for (const section of sections) {
        if (section.level === 1 || section.level === split || entries.length === 0) {
            entries.push({ title: section.level === 1 ? chapter : section.title, lines: [] });
            entries.at(-1)!.lines.push(markdown(section.paragraphs));
        } else {
            entries
                .at(-1)!
                .lines.push(
                    `${"#".repeat(Math.min(section.level + 1, 6))} ${section.title}`,
                    markdown(section.paragraphs),
                );
        }
    }
    return entries
        .filter((entry) => entry.lines.some((line) => line.trim().length > 0))
        .map((entry) => {
            let id = `rule.${chapterId}.${slug(entry.title)}`;
            while (used.has(id)) id += "-2";
            used.add(id);
            return {
                id,
                name: entry.title === chapter ? chapter : entry.title.replace(/ \[État\]$/, ""),
                body: entry.lines.filter((line) => line.trim().length > 0).join("\n\n"),
                schema: { system: SYSTEM, kind: "rule" },
                path: ["Règles", chapter],
            };
        });
}

// --- Ensemble ------------------------------------------------------------------------------------------------------

function about(): CompendiumEntry {
    return {
        id: "about",
        name: "À propos du SRD 5.2.1",
        body: [
            ATTRIBUTION_FR,
            "Sénéchal est compatible avec la cinquième édition. Les textes français viennent du PDF officiel du SRD 5.2.1 ; " +
                "les valeurs de jeu de 5e-database (licence MIT).",
        ].join("\n\n"),
        path: [],
    };
}

export function compendiumEntries(): CompendiumEntry[] {
    return [
        about(),
        ...srd.spells.map(spellEntry),
        ...srd.monsters.map(monsterEntry),
        ...srd.magicItems.map(magicItemEntry),
        ...srd.equipment.map(equipmentEntry),
        ...srd.classes.map(classEntry),
        ...srd.subclasses.map(subclassEntry),
        ...srd.features.map(featureEntry),
        ...srd.feats.map(featEntry),
        ...srd.species.map((origin) => originEntry("species", origin, ["Origines", "Espèces"])),
        ...srd.backgrounds.map((origin) => originEntry("background", origin, ["Origines", "Historiques"])),
        ...srd.conditions.map(conditionEntry),
        ...RULE_CHAPTERS.flatMap((chapter) => ruleEntries(chapter, srd.rules[chapter] ?? [])),
    ];
}

export const compendiumViews: CompendiumView[] = [
    { at: ["Sorts"], name: "Par école", by: "École" },
    { at: ["Créatures"], name: "Par FP", by: "FP" },
    {
        at: ["Objets magiques"],
        name: "Par rareté",
        by: "Rareté",
        order: ["Courant", "Peu courant", "Rare", "Très rare", "Légendaire", "Artefact", "Variable"],
    },
];
