// Évaluation d'un personnage : construction + SRD + état de jeu → fiche calculée par le moteur de règles,
// avec le détail des principales valeurs (« CA 15 = 11 armure de cuir + 2 Dex + 2 bouclier »).

import {
    ABILITIES,
    type Abilities,
    type Ability,
    type Armor,
    type CharacterInput,
    type Effect,
    type Sheet,
    type WeaponAttack,
    computeSheet,
    modifier,
    weaponAttack,
} from "@senechal/rules-5e";
import { type Equipment, type Monster, srd } from "@senechal/srd-data";

import { equipmentData, homebrewEffects, monsterData } from "./content";
import { monsterActions } from "./creature";
import type { Character, CharacterBuild } from "./model";

export interface Term {
    label: string;
    value: number;
}

export interface Breakdown {
    total: number;
    terms: Term[];
    /** Vrai si une valeur imposée à la main remplace le calcul. */
    overridden: boolean;
}

export interface Attack extends WeaponAttack {
    itemId: string;
    name: string;
    properties: string[];
    range: string | null;
}

export interface EvaluatedCharacter {
    sheet: Sheet;
    input: CharacterInput;
    abilities: Abilities;
    breakdowns: { ac: Breakdown; hpMax: Breakdown; abilities: Record<Ability, Breakdown> };
    attacks: Attack[];
    effects: Effect[];
}

const classById = new Map(srd.classes.map((klass) => [klass.id, klass]));

function effect(id: string, name: string, modifiers: Effect["modifiers"]): Effect {
    return { id, name, source: "règles", modifiers };
}

/** Effets automatiques des aptitudes de classe, dons et traits du SRD qui modifient la fiche. */
export function automaticEffects(build: CharacterBuild, armor: Armor | null): Effect[] {
    const effects: Effect[] = [];
    const level = (classId: string): number => build.classes.find((entry) => entry.id === classId)?.level ?? 0;
    const subclass = (id: string): boolean => build.classes.some((entry) => entry.subclass?.srd === id);

    if (level("barbarian") >= 1)
        effects.push(
            effect("barbarian-unarmored-defense", "Défense sans armure", [
                { target: "ac.formula", op: "flag", text: "10+dex+con" },
            ]),
        );
    if (level("barbarian") >= 5 && armor?.type !== "heavy")
        effects.push(
            effect("barbarian-fast-movement", "Déplacement rapide", [{ target: "speed", op: "add", value: 3 }]),
        );
    if (level("barbarian") >= 7)
        effects.push(
            effect("barbarian-feral-instinct", "Instinct sauvage", [
                { target: "d20.check.dex.initiative", op: "advantage" },
            ]),
        );
    if (level("barbarian") >= 20)
        effects.push(
            effect("barbarian-primal-champion", "Champion primitif", [
                { target: "ability.str", op: "add", value: 4 },
                { target: "ability.con", op: "add", value: 4 },
            ]),
        );
    if (level("bard") >= 2)
        effects.push(
            effect("bard-jack-of-all-trades", "Touche-à-tout", [{ target: "flag.jackOfAllTrades", op: "flag" }]),
        );
    if (level("monk") >= 1)
        effects.push(
            effect("monk-unarmored-defense", "Défense sans armure", [
                { target: "ac.formula", op: "flag", text: "10+dex+wis!shield" },
            ]),
        );
    const monk = level("monk");
    if (monk >= 2 && armor === null) {
        const bonus = monk >= 18 ? 9 : monk >= 14 ? 7.5 : monk >= 10 ? 6 : monk >= 6 ? 4.5 : 3;
        effects.push(
            effect("monk-unarmored-movement", "Déplacement sans armure", [
                { target: "speed", op: "add", value: bonus },
            ]),
        );
    }
    if (monk >= 20)
        effects.push(
            effect("monk-body-and-mind", "Esprit et corps", [
                { target: "ability.dex", op: "add", value: 4 },
                { target: "ability.wis", op: "add", value: 4 },
            ]),
        );
    if (subclass("draconic-sorcery") && level("sorcerer") >= 3)
        effects.push(
            effect("draconic-sorcery-draconic-resilience", "Résistance draconique", [
                { target: "ac.formula", op: "flag", text: "10+dex+cha" },
                { target: "hp.max", op: "add", value: level("sorcerer") },
            ]),
        );

    const feats = new Set(build.feats.filter((feat) => !feat.disabled).map((feat) => feat.srd));
    if (feats.has("alert"))
        effects.push(effect("alert", "Vigilant", [{ target: "d20.check.dex.initiative", op: "add", value: "prof" }]));
    if (feats.has("defense") && armor !== null)
        effects.push(effect("defense", "Défense", [{ target: "ac", op: "add", value: 1 }]));
    if (build.species?.srd === "dwarf")
        effects.push(effect("dwarven-toughness", "Ténacité naine", [{ target: "hp.perLevel", op: "add", value: 1 }]));
    return effects;
}

function equipped(build: CharacterBuild): { armor: Armor | null; armorItem: Equipment | null; shield: boolean } {
    let armor: Armor | null = null;
    let armorItem: Equipment | null = null;
    let shield = false;
    for (const item of build.inventory) {
        if (!item.equipped || item.disabled || item.srd === undefined) continue;
        const data = equipmentData(item.srd);
        if (data?.armorClass === null || data?.armorClass === undefined) continue;
        if (data.id === "shield") {
            shield = true;
            continue;
        }
        const type = data.categories.includes("heavy-armor")
            ? "heavy"
            : data.categories.includes("medium-armor")
              ? "medium"
              : "light";
        armorItem = data;
        armor = {
            base: data.armorClass.base,
            type,
            strMinimum: data.strMinimum ?? undefined,
            stealthDisadvantage: data.stealthDisadvantage ?? false,
        };
    }
    return { armor, armorItem, shield };
}

function proficientWith(build: CharacterBuild, item: Equipment): boolean {
    const first = classById.get(build.classes[0]?.id ?? "");
    const proficiencies = new Set(first?.proficiencies ?? []);
    // Multiclassage : seules les maîtrises de multiclassage des classes suivantes s'ajoutent.
    for (const entry of build.classes.slice(1)) {
        const multiclass = classById.get(entry.id)?.multiclassing as
            | { proficiencies?: { index: string }[] }
            | undefined;
        for (const proficiency of multiclass?.proficiencies ?? []) proficiencies.add(proficiency.index);
    }
    if (item.categories.includes("simple-weapons") && proficiencies.has("simple-weapons")) return true;
    if (item.categories.includes("martial-weapons") && proficiencies.has("martial-weapons")) return true;
    return proficiencies.has(item.id) || proficiencies.has(`${item.id}s`);
}

function abilityScores(build: CharacterBuild): { scores: Abilities; breakdowns: Record<Ability, Breakdown> } {
    const scores = {} as Abilities;
    const breakdowns = {} as Record<Ability, Breakdown>;
    for (const ability of ABILITIES) {
        const terms: Term[] = [{ label: "base", value: build.baseAbilities[ability] }];
        if (build.backgroundBonus[ability]) terms.push({ label: "historique", value: build.backgroundBonus[ability]! });
        if (build.abilityIncreases[ability])
            terms.push({ label: "améliorations", value: build.abilityIncreases[ability]! });
        const total = Math.min(
            20,
            terms.reduce((sum, term) => sum + term.value, 0),
        );
        scores[ability] = total;
        breakdowns[ability] = { total, terms, overridden: false };
    }
    return { scores, breakdowns };
}

export function evaluate(character: Character): EvaluatedCharacter {
    const { build, play } = character;
    const { scores: own, breakdowns: abilityBreakdowns } = abilityScores(build);
    const { armor, armorItem, shield } = equipped(build);
    const beast = play.shape ? (monsterData(play.shape.monster) ?? play.shape.statBlock) : undefined;
    // Wild Shape keeps Intelligence, Wisdom and Charisma; Polymorph replaces every ability.
    const scores: Abilities =
        beast === undefined
            ? own
            : play.shape!.kind === "polymorph"
              ? { ...beast.abilities }
              : { ...own, str: beast.abilities.str, dex: beast.abilities.dex, con: beast.abilities.con };
    const effects = [
        ...automaticEffects(build, beast === undefined ? armor : null),
        ...homebrewEffects(build),
        ...build.customEffects,
        ...play.activeEffects,
        ...(beast === undefined ? [] : [shapeEffect(beast)]),
    ];
    const speciesData = srd.species.find((species) => species.id === build.species?.srd)?.data as
        | { speed?: number }
        | undefined;

    const input: CharacterInput = {
        abilities: scores,
        classes: build.classes.map((entry) => ({ id: entry.id, level: entry.level, subclass: entry.subclass?.srd })),
        saves: build.savingThrows,
        skills: build.skills,
        armor,
        shield: shield ? {} : null,
        armorProficient: armorItem === null ? true : armorProficiency(build, armorItem),
        speed: speciesData?.speed === undefined ? 9 : Math.round(speciesData.speed * 0.3 * 10) / 10,
        hpRolls: build.hpRolls,
        effects,
        conditions: play.conditions,
        exhaustion: play.exhaustion,
        overrides: build.overrides,
    };
    const sheet = computeSheet(input);

    const acTerms: Term[] = [];
    if (armorItem && armor) {
        acTerms.push({ label: armorItem.name.fr ?? armorItem.id, value: armor.base });
        const dex = modifier(sheet.abilities.dex.score);
        const dexBonus = armor.type === "light" ? dex : armor.type === "medium" ? Math.min(dex, 2) : 0;
        if (dexBonus !== 0) acTerms.push({ label: "Dex", value: dexBonus });
    } else acTerms.push({ label: "sans armure", value: sheet.ac - (shield ? 2 : 0) });
    if (shield) acTerms.push({ label: "bouclier", value: 2 });
    const acRest = sheet.ac - acTerms.reduce((sum, term) => sum + term.value, 0);
    if (acRest !== 0) acTerms.push({ label: "effets", value: acRest });

    const hpTerms: Term[] = [{ label: "dés de vie et Con", value: sheet.hpMax }];

    const attacks: Attack[] = beast === undefined ? [] : beastAttacks(beast);
    for (const item of beast === undefined ? build.inventory : []) {
        if (item.disabled || item.srd === undefined) continue;
        const data = equipmentData(item.srd);
        if (!data?.damage) continue;
        const attack = weaponAttack(
            {
                damage: data.damage.damage_dice,
                damageType: data.damage.damage_type.index,
                versatile: data.twoHandedDamage?.damage_dice,
                properties: data.properties,
                ranged: data.categories.includes("ranged-weapons"),
                mastery: data.mastery,
                proficient: proficientWith(build, data),
            },
            Object.fromEntries(ABILITIES.map((ability) => [ability, sheet.abilities[ability].score])) as Abilities,
            sheet.proficiency,
        );
        const range = data.range?.long
            ? `${feet(data.range.normal)}/${feet(data.range.long)}`
            : data.throwRange
              ? `${feet(data.throwRange.normal)}/${feet(data.throwRange.long)}`
              : null;
        attacks.push({ ...attack, itemId: item.id, name: item.name, properties: data.properties, range });
    }

    return {
        sheet,
        input,
        abilities: scores,
        breakdowns: {
            ac: { total: sheet.ac, terms: acTerms, overridden: build.overrides.ac !== undefined },
            hpMax: { total: sheet.hpMax, terms: hpTerms, overridden: build.overrides["hp.max"] !== undefined },
            abilities: abilityBreakdowns,
        },
        attacks,
        effects,
    };
}

function feet(value: number): string {
    return `${String(Math.round(value * 0.3 * 10) / 10).replace(".", ",")} m`;
}

function armorProficiency(build: CharacterBuild, item: Equipment): boolean {
    const proficiencies = new Set(
        build.classes.flatMap((entry, index) => {
            const klass = classById.get(entry.id);
            if (index === 0) return klass?.proficiencies ?? [];
            const multiclass = klass?.multiclassing as { proficiencies?: { index: string }[] } | undefined;
            return (multiclass?.proficiencies ?? []).map((proficiency) => proficiency.index);
        }),
    );
    // « all-armor » (Guerrier, Paladin) couvre les armures légères, intermédiaires et lourdes.
    if (proficiencies.has("all-armor")) return true;
    if (item.categories.includes("light-armor")) return proficiencies.has("light-armor");
    if (item.categories.includes("medium-armor")) return proficiencies.has("medium-armor");
    if (item.categories.includes("heavy-armor")) return proficiencies.has("heavy-armor");
    return true;
}

/** Walking speed of a stat block in meters (« 40 ft. » → 12). */
export function walkSpeed(monster: Monster): number {
    const walk = monster.speed.walk;
    const feet = typeof walk === "string" ? Number.parseInt(walk, 10) : Number.NaN;
    return Number.isNaN(feet) ? 9 : Math.round(feet * 0.3 * 10) / 10;
}

function shapeEffect(beast: Monster): Effect {
    return effect("shape", `Forme : ${beast.name.fr ?? beast.name.en ?? beast.id}`, [
        { target: "ac", op: "set", value: beast.ac },
        { target: "speed", op: "set", value: walkSpeed(beast) },
    ]);
}

function beastAttacks(beast: Monster): Attack[] {
    return monsterActions(beast)
        .filter((action) => action.attackBonus !== null && action.damage.length > 0)
        .map((action) => ({
            ability: "str" as const,
            attackBonus: action.attackBonus!,
            damage: action.damage
                .filter((part) => part.condition === undefined)
                .map((part) => part.dice)
                .join("+"),
            damageType: action.damage[0]!.type,
            mastery: null,
            itemId: action.id,
            name: action.name,
            properties: [],
            range: null,
        }));
}
