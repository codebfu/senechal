// Combat : dégâts (résistances, vulnérabilités, immunités, PV temporaires), soins, jets contre la mort,
// concentration et attaques avec une arme.

import { type Abilities, modifier } from "./abilities";

export interface HitPoints {
    current: number;
    max: number;
    temp: number;
}

export interface Defenses {
    resistances?: readonly string[];
    immunities?: readonly string[];
    vulnerabilities?: readonly string[];
}

export interface DamageInstance {
    amount: number;
    type: string;
    /** Dégâts magiques ou non, pour les défenses conditionnelles ; non utilisé par défaut. */
    magical?: boolean;
}

const matches = (list: readonly string[] | undefined, type: string): boolean =>
    list?.includes(type) === true || list?.includes("all") === true;

/** Ordre 2024 : immunité, puis résistance (moitié arrondie à l'inférieur), puis vulnérabilité (double). */
export function adjustDamage(instance: DamageInstance, defenses: Defenses = {}): number {
    if (matches(defenses.immunities, instance.type)) return 0;
    let amount = Math.max(0, instance.amount);
    if (matches(defenses.resistances, instance.type)) amount = Math.floor(amount / 2);
    if (matches(defenses.vulnerabilities, instance.type)) amount *= 2;
    return amount;
}

export interface DamageResult {
    hp: HitPoints;
    /** Dégâts après défenses, avant les PV temporaires. */
    total: number;
    /** Dégâts retirés des PV réels. */
    lost: number;
    droppedToZero: boolean;
    instantDeath: boolean;
    /** DD du jet de sauvegarde de Constitution pour maintenir la concentration, s'il y a eu des dégâts. */
    concentrationDc: number | null;
}

export function concentrationDc(damage: number): number {
    return Math.min(30, Math.max(10, Math.floor(damage / 2)));
}

export function applyDamage(
    hp: HitPoints,
    instances: readonly DamageInstance[],
    defenses: Defenses = {},
): DamageResult {
    const total = instances.reduce((sum, instance) => sum + adjustDamage(instance, defenses), 0);
    const absorbed = Math.min(hp.temp, total);
    const remaining = total - absorbed;
    const lost = Math.min(hp.current, remaining);
    const current = hp.current - lost;
    return {
        hp: { ...hp, current, temp: hp.temp - absorbed },
        total,
        lost,
        droppedToZero: hp.current > 0 && current === 0,
        // Mort instantanée : les dégâts restants après être tombé à 0 atteignent le maximum de PV.
        instantDeath: current === 0 && remaining - lost >= hp.max,
        concentrationDc: total > 0 ? concentrationDc(total) : null,
    };
}

export function heal(hp: HitPoints, amount: number): HitPoints {
    return { ...hp, current: Math.min(hp.max, hp.current + Math.max(0, amount)) };
}

/** Les PV temporaires ne se cumulent pas : on garde le plus grand total. */
export function grantTemporary(hp: HitPoints, amount: number): HitPoints {
    return { ...hp, temp: Math.max(hp.temp, amount) };
}

export interface DeathSaves {
    successes: number;
    failures: number;
}

export type DeathState = "dying" | "stable" | "dead" | "revived";

export function deathState(saves: DeathSaves): DeathState {
    if (saves.failures >= 3) return "dead";
    if (saves.successes >= 3) return "stable";
    return "dying";
}

/** Jet contre la mort : 10+ réussite, 1 compte deux échecs, 20 rend 1 PV. */
export function rollDeathSave(saves: DeathSaves, d20: number): { saves: DeathSaves; state: DeathState } {
    if (d20 === 20) return { saves: { successes: 0, failures: 0 }, state: "revived" };
    const next =
        d20 >= 10
            ? { ...saves, successes: saves.successes + 1 }
            : { ...saves, failures: saves.failures + (d20 === 1 ? 2 : 1) };
    return { saves: next, state: deathState(next) };
}

/** Dégâts subis à 0 PV : un échec, deux sur un coup critique ; mort si les dégâts atteignent le maximum de PV. */
export function damageAtZero(
    saves: DeathSaves,
    damage: number,
    maxHp: number,
    critical = false,
): { saves: DeathSaves; state: DeathState } {
    if (damage >= maxHp) return { saves: { ...saves, failures: 3 }, state: "dead" };
    const next = { ...saves, failures: saves.failures + (critical ? 2 : 1) };
    return { saves: next, state: deathState(next) };
}

export interface Weapon {
    damage: string;
    damageType: string;
    properties: readonly string[];
    /** Dés en maniement à deux mains (propriété polyvalente). */
    versatile?: string;
    ranged?: boolean;
    mastery?: string | null;
    /** Bonus magique à l'attaque et aux dégâts. */
    bonus?: number;
    proficient?: boolean;
}

export interface AttackOptions {
    twoHanded?: boolean;
    /** Attaque supplémentaire de la propriété Légère : pas de modificateur aux dégâts, sauf s'il est négatif. */
    offHand?: boolean;
    /** Style de combat à deux armes : le modificateur s'ajoute quand même. */
    twoWeaponFighting?: boolean;
    attackBonus?: number;
    damageBonus?: number;
}

export interface WeaponAttack {
    ability: "str" | "dex";
    attackBonus: number;
    damage: string;
    damageType: string;
    mastery: string | null;
}

/** Attaque avec une arme : Force au contact, Dextérité à distance, la meilleure des deux avec Finesse. */
export function weaponAttack(
    weapon: Weapon,
    abilities: Abilities,
    proficiency: number,
    options: AttackOptions = {},
): WeaponAttack {
    const str = modifier(abilities.str);
    const dex = modifier(abilities.dex);
    const ability = weapon.properties.includes("finesse") ? (dex > str ? "dex" : "str") : weapon.ranged ? "dex" : "str";
    const mod = ability === "dex" ? dex : str;
    const magic = weapon.bonus ?? 0;
    const attackBonus = mod + (weapon.proficient === false ? 0 : proficiency) + magic + (options.attackBonus ?? 0);
    const dice = options.twoHanded && weapon.versatile ? weapon.versatile : weapon.damage;
    const damageMod =
        (options.offHand && !options.twoWeaponFighting ? Math.min(0, mod) : mod) + magic + (options.damageBonus ?? 0);
    const damage = damageMod === 0 ? dice : `${dice}${damageMod > 0 ? "+" : "-"}${Math.abs(damageMod)}`;
    return { ability, attackBonus, damage, damageType: weapon.damageType, mastery: weapon.mastery ?? null };
}

/** Résultat d'un jet d'attaque : 20 naturel touche et fait un critique, 1 naturel rate. */
export function attackHits(d20: number, total: number, ac: number): { hit: boolean; critical: boolean } {
    if (d20 === 20) return { hit: true, critical: true };
    if (d20 === 1) return { hit: false, critical: false };
    return { hit: total >= ac, critical: false };
}
