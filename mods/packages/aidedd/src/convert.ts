// Import d'un personnage AideDD : chaque élément est relié au SRD, créé « à compléter » s'il en est absent,
// ou importé désactivé s'il contredit les règles. Le rapport liste chaque élément et son traitement.

import type { CharacterBuild, ClassChoice, ContentRef, InventoryItem, SpellChoice } from "@senechal/character";
import { emptyBuild } from "@senechal/character";
import {
    ABILITIES,
    type Ability,
    CLASSES,
    type Proficiency,
    type Skill,
    pactSlots,
    spellSlots,
} from "@senechal/rules-5e";
import { srd } from "@senechal/srd-data";

import { SKILL_IDS, classFromId } from "./ids";
import { findInvocation, findLineage, findSrd, findSubclass, normalize, srdName } from "./names";
import { type CreatorFile, parseCreator, splitList } from "./xml";

export const SUPPORTED_VERSION = "0.8";

export type ReportStatus = "srd" | "custom" | "disabled" | "kept" | "unresolved";

export interface ReportItem {
    /** Balise AideDD d'origine. */
    field: string;
    section: string;
    value: string;
    status: ReportStatus;
    srd?: string;
    note?: string;
}

export interface ImportResult {
    build: CharacterBuild;
    report: ReportItem[];
    warnings: string[];
    file: CreatorFile;
}

const ABILITY_TAGS: Record<Ability, string> = {
    str: "str",
    dex: "dex",
    con: "con",
    int: "int",
    wis: "wis",
    cha: "cha",
};

/** Champs non convertis mais conservés dans le fichier, qui repartent tels quels à l'export. */
const KEPT_FIELDS: Record<string, string> = {
    manoeuv: "Manœuvres",
    choice: "Choix de classe",
    ritual: "Rituels",
    customNames: "Noms personnalisés",
    customTrait: "Traits personnalisés",
    lang: "Langues",
    align: "Alignement",
};

function number(value: string | undefined, fallback = 0): number {
    const parsed = Number.parseInt((value ?? "").replace("+", ""), 10);
    return Number.isNaN(parsed) ? fallback : parsed;
}

let counter = 0;
function itemId(): string {
    counter += 1;
    return `aidedd-${counter}`;
}

export function importAidedd(xml: string): ImportResult {
    counter = 0;
    const file = parseCreator(xml);
    const f = (tag: string): string => file.fields.get(tag) ?? "";
    const report: ReportItem[] = [];
    const warnings: string[] = [];
    if (file.version !== SUPPORTED_VERSION) {
        warnings.push(
            `Version de format ${file.version ?? "absente"} : seule la version ${SUPPORTED_VERSION} est vérifiée, l'import peut être incomplet.`,
        );
    }
    const build = emptyBuild(f("name"));
    build.xp = number(f("XP"));

    // Classes et sous-classe
    for (const slot of [1, 2]) {
        const level = number(f(`level${slot}`));
        if (level <= 0) continue;
        const id = classFromId(f(`class${slot}`));
        if (id === null) {
            report.push({
                field: `class${slot}`,
                section: "Classe",
                value: f(`class${slot}`),
                status: "unresolved",
                note: "identifiant de classe inconnu",
            });
            continue;
        }
        build.classes.push({ id, level });
        report.push({
            field: `class${slot}`,
            section: "Classe",
            value: `${srd.terms.classes[id] ?? id} niveau ${level}`,
            status: "srd",
            srd: id,
        });
    }
    const subclassName = f("subClassName").trim();
    if (subclassName) {
        const found = findSubclass(subclassName);
        const target: ClassChoice | undefined =
            build.classes.find((entry) => entry.id === found?.classId) ??
            build.classes.find((entry) => entry.level >= 3) ??
            build.classes[0];
        if (target) {
            const disabled = target.level < 3;
            target.subclass = { name: subclassName, srd: found?.id, disabled: disabled || undefined };
            report.push({
                field: "subClassName",
                section: "Sous-classe",
                value: subclassName,
                status: disabled ? "disabled" : found ? "srd" : "custom",
                srd: found?.id,
                note: disabled ? "sous-classe avant le niveau 3" : undefined,
            });
        }
    }
    const level = build.classes.reduce((sum, entry) => sum + entry.level, 0);

    // Espèce, lignage, historique
    const speciesName = f("speciesName").trim();
    if (speciesName) {
        const match = /^(.*?)\s*\((.*)\)\s*$/.exec(speciesName);
        const base = match ? match[1]! : speciesName;
        const speciesId = findSrd("species", base);
        build.species = { name: base, srd: speciesId };
        report.push({
            field: "speciesName",
            section: "Espèce",
            value: base,
            status: speciesId ? "srd" : "custom",
            srd: speciesId,
        });
        if (match) {
            const lineageId = speciesId ? findLineage(speciesId, match[2]!) : undefined;
            build.lineage = { name: match[2]!, srd: lineageId };
            report.push({
                field: "speciesName",
                section: "Lignage",
                value: match[2]!,
                status: lineageId ? "srd" : "custom",
                srd: lineageId,
            });
        }
    }
    const backName = f("backName").trim();
    if (backName) {
        const id = findSrd("backgrounds", backName);
        build.background = { name: backName, srd: id };
        report.push({
            field: "backName",
            section: "Historique",
            value: backName,
            status: id ? "srd" : "custom",
            srd: id,
        });
    }

    // Caractéristiques
    for (const ability of ABILITIES) {
        build.baseAbilities[ability] = number(f(ABILITY_TAGS[ability]), 10);
        const bonus = number(f(`b${ABILITY_TAGS[ability]}`));
        if (bonus !== 0) {
            build.backgroundBonus[ability] = bonus;
            report.push({
                field: `b${ability}`,
                section: "Bonus d'historique",
                value: `${bonus > 0 ? "+" : ""}${bonus} ${srd.terms.abilityAbbreviations[ability]}`,
                status: "srd",
            });
        }
    }

    // Compétences : historique (2), classe (selon le nombre de choix de la classe), expertise
    const skills: Partial<Record<Skill, Proficiency>> = {};
    const addSkills = (tag: string, count: number, value: Proficiency, section: string): void => {
        for (const raw of splitList(f(tag)).slice(0, count)) {
            if (raw === "") continue;
            const skill = SKILL_IDS[Number(raw)];
            if (skill === undefined) {
                report.push({
                    field: tag,
                    section,
                    value: raw,
                    status: "unresolved",
                    note: "identifiant de compétence inconnu",
                });
                continue;
            }
            if (value === 2 && !skills[skill]) continue;
            skills[skill] = value;
            report.push({ field: tag, section, value: srd.terms.skills[skill] ?? skill, status: "srd", srd: skill });
        }
    };
    const firstClass = srd.classes.find((klass) => klass.id === build.classes[0]?.id);
    const classChoices =
        firstClass?.proficiencyChoices.find(
            (choice) => choice.desc.toLowerCase().includes("skill") || choice.desc.includes("Choose"),
        )?.choose ?? 2;
    addSkills("skillB", 2, 1, "Compétence d'historique");
    addSkills("skillC", classChoices, 1, "Compétence de classe");
    addSkills("skillE", 18, 2, "Expertise");
    build.skills = skills;

    // Maîtrises d'outils
    build.tools = splitList(f("tool")).filter(Boolean);
    for (const tool of build.tools) {
        const id = findSrd("equipment", tool);
        report.push({
            field: "tool",
            section: "Maîtrise d'outil",
            value: tool,
            status: id ? "srd" : "custom",
            srd: id,
        });
    }

    // Dons et manifestations
    for (const name of splitList(f("feats")).filter(Boolean)) {
        const id = findSrd("feats", name);
        build.feats.push({ name, srd: id });
        report.push({ field: "feats", section: "Don", value: name, status: id ? "srd" : "custom", srd: id });
    }
    const warlockLevel = build.classes.find((entry) => entry.id === "warlock")?.level ?? 0;
    for (const name of splitList(f("invoc")).filter(Boolean)) {
        const found = findInvocation(name);
        const disabled = found !== undefined && found.level > warlockLevel;
        build.invocations.push({
            name,
            srd: found ? normalize(name).replace(/ /g, "-") : undefined,
            disabled: disabled || undefined,
        });
        report.push({
            field: "invoc",
            section: "Manifestation occulte",
            value: name,
            status: disabled ? "disabled" : found ? "srd" : "custom",
            note: disabled ? `requiert le niveau d'Occultiste ${found!.level}` : undefined,
        });
    }

    // Sorts : spellsN = sorts de niveau N % 10 de la classe 1 (N < 10) ou 2 (N ≥ 10) ; options = sorts de dons
    const maxSpellLevel = (() => {
        const slots = spellSlots(
            build.classes.map((entry) => ({ id: entry.id, level: entry.level, subclass: entry.subclass?.srd })),
        );
        const highest = slots.reduce((max, count, index) => (count > 0 ? index + 1 : max), 0);
        return Math.max(highest, pactSlots(warlockLevel).level);
    })();
    const addSpell = (name: string, rowLevel: number | null, source: string | null, field: string): void => {
        const id = findSrd("spells", name);
        const spellLevel = id ? srd.spells.find((spell) => spell.id === id)!.level : (rowLevel ?? 0);
        const disabled = spellLevel > maxSpellLevel && source !== "feat";
        const spell: SpellChoice = { name, srd: id, level: spellLevel, source, disabled: disabled || undefined };
        build.spells.push(spell);
        const note = disabled
            ? `sort du niveau ${spellLevel}, au-delà des emplacements du personnage`
            : id && normalize(srdName("spells", id)) !== normalize(name)
              ? `nom officiel : ${srdName("spells", id)}`
              : undefined;
        report.push({
            field,
            section: "Sort",
            value: name,
            status: disabled ? "disabled" : id ? "srd" : "custom",
            srd: id,
            note,
        });
    };
    for (let row = 0; row < 20; row++) {
        const classId = build.classes[row < 10 ? 0 : 1]?.id ?? null;
        for (const name of splitList(f(`spells${row}`)).filter(Boolean))
            addSpell(name, row % 10, classId, `spells${row}`);
    }
    for (let option = 0; option <= 6; option++) {
        for (const name of splitList(f(`option${option}`))) {
            if (name === "" || /^\d+$/.test(name)) continue;
            if (findSrd("spells", name) === undefined && !build.feats.some((feat) => feat.srd === "magic-initiate"))
                continue;
            addSpell(name, null, "feat", `option${option}`);
        }
    }

    // PV : hp[i] = PV gagnés au niveau i, sans le modificateur de Constitution
    const hp = splitList(f("hp"));
    const hitDie = CLASSES[build.classes[0]?.id ?? ""]?.hitDie;
    if (hitDie && hp[1] !== undefined && hp[1] !== "" && number(hp[1]) !== hitDie) {
        report.push({
            field: "hp",
            section: "Points de vie",
            value: hp[1],
            status: "kept",
            note: `niveau 1 : Sénéchal applique le maximum du dé (${hitDie})`,
        });
    }
    for (let index = 2; index <= level; index++) {
        const entry = classAtLevel(build.classes, index);
        const average = CLASSES[entry]!.hitDie / 2 + 1;
        build.hpRolls.push(hp[index] ? number(hp[index], average) : average);
    }

    // Équipement : armure et armes (structurés), puis le texte libre
    const [armorName, shieldText] = splitList(f("armor"));
    // Les objets des champs armure et armes sont repris dans le texte libre : on ne les compte qu'une fois.
    const structured = new Set<string>();
    const addItem = (name: string, quantity: number, field: string, equipped = false, note?: string): void => {
        const id = findSrd("equipment", name) ?? findSrd("magicItems", name);
        if (id && structured.has(id) && field !== "armor" && field !== "weapons") {
            structured.delete(id);
            return;
        }
        if (id && (field === "armor" || field === "weapons")) structured.add(id);
        const item: InventoryItem = {
            id: itemId(),
            name: id ? srdName(findSrd("equipment", name) ? "equipment" : "magicItems", id) : name,
            srd: id,
            quantity,
            equipped: equipped || undefined,
            notes: note,
        };
        build.inventory.push(item);
        report.push({
            field,
            section: "Équipement",
            value: quantity > 1 ? `${name} (${quantity})` : name,
            status: id ? "srd" : "custom",
            srd: id,
        });
    };
    if (armorName && normalize(armorName) !== "sans armure") addItem(armorName, 1, "armor", true);
    if (shieldText && !normalize(shieldText).startsWith("sans")) addItem("Bouclier", 1, "armor", true);
    const weapons = splitList(f("weapons"));
    for (let index = 0; index + 1 < weapons.length; index += 2) {
        const name = weapons[index]!;
        if (name === "" || name === "-") continue;
        addItem(name, Math.max(1, number(weapons[index + 1], 1)), "weapons");
    }
    for (const raw of f("equipment").split(/[,\n]/)) {
        const text = raw.trim();
        if (text === "" || text === "...") continue;
        const match = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(text);
        const base = match ? match[1]! : text;
        const inside = match?.[2] ?? "";
        const quantity = /^\d+$/.test(inside) ? Number(inside) : 1;
        const note = quantity === 1 && inside ? inside : undefined;
        // « Focaliseur arcanique (orbe) » : l'objet précis est entre parenthèses
        if (note && (findSrd("equipment", note) ?? findSrd("magicItems", note))) addItem(note, 1, "equipment");
        else addItem(base, quantity, "equipment", false, note);
    }
    for (const slot of [1, 2, 3]) {
        const name = f(`attun${slot}`).trim();
        if (!name) continue;
        const item = build.inventory.find((entry) => normalize(entry.name) === normalize(name));
        if (item) item.attuned = true;
        else addItem(name, 1, `attun${slot}`);
        const attuned = build.inventory.find((entry) => normalize(entry.name) === normalize(name));
        if (attuned) attuned.attuned = true;
    }
    for (const coin of ["cp", "sp", "ep", "gp", "pp"] as const) build.currency[coin] = number(f(coin));
    if (build.currency.gp || build.currency.sp || build.currency.cp || build.currency.pp || build.currency.ep) {
        const total = (["pp", "gp", "ep", "sp", "cp"] as const)
            .filter((coin) => build.currency[coin])
            .map((coin) => `${build.currency[coin]} ${coinLabel(coin)}`);
        report.push({ field: "gp", section: "Monnaie", value: total.join(", "), status: "srd" });
    }

    // Texte libre
    build.appearance = f("appearance") === "..." ? "" : f("appearance");
    build.backstory = f("backstory") === "..." ? "" : f("backstory");

    // Champs gardés tels quels
    for (const [tag, section] of Object.entries(KEPT_FIELDS)) {
        const value = f(tag);
        if (splitList(value).some((item) => item !== "" && item !== "0")) {
            report.push({
                field: tag,
                section,
                value,
                status: "kept",
                note: "identifiants AideDD conservés pour l'export ; correspondance à confirmer",
            });
        }
    }
    for (let slot = 1; slot <= 3; slot++) {
        const name = f(`cantNam${slot}`).trim();
        if (name)
            report.push({ field: `cantNam${slot}`, section: "Attaque personnalisée", value: name, status: "kept" });
    }
    return { build, report, warnings, file };
}

function classAtLevel(classes: readonly ClassChoice[], characterLevel: number): string {
    // AideDD ne dit pas dans quel ordre les niveaux ont été pris : classe 1 d'abord, puis classe 2.
    let remaining = characterLevel;
    for (const entry of classes) {
        if (remaining <= entry.level) return entry.id;
        remaining -= entry.level;
    }
    return classes.at(-1)!.id;
}

function coinLabel(coin: string): string {
    return { cp: "pc", sp: "pa", ep: "pe", gp: "po", pp: "pp" }[coin] ?? coin;
}

export function refsByStatus(report: readonly ReportItem[], status: ReportStatus): ReportItem[] {
    return report.filter((item) => item.status === status);
}

export type { ContentRef };
