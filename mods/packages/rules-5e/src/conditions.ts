// États du glossaire des règles 2024 (SRD 5.2.1) traduits en modificateurs.
// Ce qui ne se calcule pas (cible du charme, source de la peur, vue) reste au jugement du MJ : seuls les effets
// mécaniques constants sont modélisés.

import type { Effect, Modifier } from "./effects";

export const CONDITIONS = [
    "blinded",
    "charmed",
    "deafened",
    "exhaustion",
    "frightened",
    "grappled",
    "incapacitated",
    "invisible",
    "paralyzed",
    "petrified",
    "poisoned",
    "prone",
    "restrained",
    "stunned",
    "unconscious",
] as const;
export type Condition = (typeof CONDITIONS)[number];

const incapacitated: Modifier[] = [{ target: "flag.incapacitated", op: "flag" }];
const failStrDex: Modifier[] = [
    { target: "d20.save.str", op: "autoFail" },
    { target: "d20.save.dex", op: "autoFail" },
];
const attackedWithAdvantage: Modifier = { target: "attackedBy", op: "advantage" };
const immobile: Modifier = { target: "speed", op: "atMost", value: 0 };

const MODIFIERS: Record<Exclude<Condition, "exhaustion">, Modifier[]> = {
    blinded: [
        { target: "d20.attack", op: "disadvantage" },
        attackedWithAdvantage,
        { target: "flag.blinded", op: "flag" },
    ],
    charmed: [{ target: "flag.charmed", op: "flag" }],
    deafened: [{ target: "flag.deafened", op: "flag" }],
    frightened: [
        { target: "d20.attack", op: "disadvantage" },
        { target: "d20.check", op: "disadvantage" },
    ],
    grappled: [immobile, { target: "flag.grappled", op: "flag" }],
    incapacitated: [...incapacitated, { target: "d20.check.dex.initiative", op: "disadvantage" }],
    invisible: [
        { target: "d20.attack", op: "advantage" },
        { target: "attackedBy", op: "disadvantage" },
        { target: "d20.check.dex.initiative", op: "advantage" },
    ],
    paralyzed: [
        ...incapacitated,
        immobile,
        ...failStrDex,
        attackedWithAdvantage,
        { target: "flag.critWithin1.5m", op: "flag" },
    ],
    petrified: [
        ...incapacitated,
        immobile,
        ...failStrDex,
        attackedWithAdvantage,
        { target: "defense.resistance", op: "flag", text: "all" },
        { target: "defense.immunity", op: "flag", text: "poison" },
        { target: "flag.immuneToPoisoned", op: "flag" },
    ],
    poisoned: [
        { target: "d20.attack", op: "disadvantage" },
        { target: "d20.check", op: "disadvantage" },
    ],
    prone: [
        { target: "d20.attack", op: "disadvantage" },
        { target: "flag.prone", op: "flag" },
    ],
    restrained: [
        immobile,
        { target: "d20.attack", op: "disadvantage" },
        { target: "d20.save.dex", op: "disadvantage" },
        attackedWithAdvantage,
    ],
    stunned: [...incapacitated, ...failStrDex, attackedWithAdvantage],
    unconscious: [
        ...incapacitated,
        immobile,
        ...failStrDex,
        attackedWithAdvantage,
        { target: "flag.prone", op: "flag" },
        { target: "flag.critWithin1.5m", op: "flag" },
    ],
};

/** Épuisement 2024 : −2 par niveau à tous les jets d20, −1,5 m de vitesse par niveau, mort au niveau 6. */
export function exhaustionModifiers(level: number): Modifier[] {
    if (level <= 0) return [];
    return [
        { target: "d20", op: "add", value: -2 * level },
        { target: "speed", op: "add", value: -1.5 * level },
    ];
}

export const MAX_EXHAUSTION = 6;

export function conditionEffects(conditions: readonly Condition[], exhaustion = 0): Effect[] {
    const effects: Effect[] = conditions
        .filter((condition): condition is Exclude<Condition, "exhaustion"> => condition !== "exhaustion")
        .map((condition) => ({ id: `condition.${condition}`, name: condition, modifiers: MODIFIERS[condition] }));
    if (exhaustion > 0)
        effects.push({ id: "condition.exhaustion", name: "exhaustion", modifiers: exhaustionModifiers(exhaustion) });
    return effects;
}

/** Mode des attaques contre une créature à terre : avantage au contact (1,5 m), désavantage au-delà. */
export function proneAttackMode(distanceMeters: number): "advantage" | "disadvantage" {
    return distanceMeters <= 1.5 ? "advantage" : "disadvantage";
}
