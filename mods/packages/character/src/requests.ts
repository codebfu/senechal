// Roll requests of a fight, kept in a room DataBlock: the DM asks for saves, concentration checks, death saves
// or a given roll; each player answers for the tokens they own, and the DM's client applies the outcome.
// Several clients write the same DataBlock, so answers are merged into the latest data and written again
// whenever someone else's write drops them.

import type { Ability, Condition, D20Test, DamageInstance, Sheet } from "@senechal/rules-5e";

import { d20Dice, withBonus } from "./combat";

export type RequestKind = "save" | "concentration" | "death" | "roll";

export interface RequestResult {
    total: number;
    natural: number | null;
    /** Saves and concentration only. */
    success?: boolean;
    /** Automatic success or failure (a condition), no dice rolled. */
    automatic?: boolean;
    by: string;
}

export interface RequestDamage {
    instances: DamageInstance[];
    /** Half damage on a successful save, otherwise none. */
    half: boolean;
}

export interface CombatRequest {
    id: string;
    kind: RequestKind;
    label: string;
    /** Tokens (global ids) that answer the request. */
    targets: string[];
    /** Names shown to the players, by token. */
    names: Record<string, string>;
    ability?: Ability;
    dc?: number;
    /** Expression to roll for a `roll` request. */
    expression?: string;
    damage?: RequestDamage;
    /** Condition given on a failed save. */
    condition?: { id: Condition; rounds?: number };
    /** What the DM's client does with a `roll` result. */
    purpose?: "initiative";
    results: Record<string, RequestResult>;
    /** Tokens whose result the DM's client already applied. */
    applied: string[];
    createdAt: number;
}

export interface CombatLog {
    version: 1;
    requests: CombatRequest[];
    [key: string]: unknown;
}

export const COMBAT_BLOCK = "combat";
const KEEP = 30;

export function emptyCombatLog(): CombatLog {
    return { version: 1, requests: [] };
}

let counter = 0;
export function requestId(now = Date.now()): string {
    counter += 1;
    return `${now.toString(36)}-${counter.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

/** Adds a request and forgets the oldest finished ones. */
export function addRequest(log: CombatLog, request: CombatRequest): CombatLog {
    const requests = [...log.requests, request];
    const finished = requests.filter((entry) => isComplete(entry));
    const excess = requests.length - KEEP;
    const dropped = new Set(finished.slice(0, Math.max(0, excess)).map((entry) => entry.id));
    return { ...log, requests: requests.filter((entry) => !dropped.has(entry.id)) };
}

export function isComplete(request: CombatRequest): boolean {
    return request.targets.every((target) => request.results[target] !== undefined);
}

export function waitingTargets(request: CombatRequest): string[] {
    return request.targets.filter((target) => request.results[target] === undefined);
}

/** Records an answer; an existing answer is never replaced (first write wins). */
export function addResult(log: CombatLog, id: string, target: string, result: RequestResult): CombatLog {
    return {
        ...log,
        requests: log.requests.map((request) =>
            request.id !== id || request.results[target] !== undefined || !request.targets.includes(target)
                ? request
                : { ...request, results: { ...request.results, [target]: result } },
        ),
    };
}

/** Answers that `mine` holds and `log` lacks: they have to be written again. */
export function missingResults(
    log: CombatLog,
    mine: ReadonlyMap<string, { id: string; target: string; result: RequestResult }>,
): { id: string; target: string; result: RequestResult }[] {
    return [...mine.values()].filter((entry) => {
        const request = log.requests.find((candidate) => candidate.id === entry.id);
        return request !== undefined && request.results[entry.target] === undefined;
    });
}

export function markApplied(log: CombatLog, id: string, target: string): CombatLog {
    return {
        ...log,
        requests: log.requests.map((request) =>
            request.id !== id || request.applied.includes(target)
                ? request
                : { ...request, applied: [...request.applied, target] },
        ),
    };
}

/** Results the DM's client has to apply. */
export function unapplied(log: CombatLog): { request: CombatRequest; target: string; result: RequestResult }[] {
    return log.requests.flatMap((request) =>
        Object.entries(request.results)
            .filter(([target]) => !request.applied.includes(target))
            .map(([target, result]) => ({ request, target, result })),
    );
}

export interface Answer {
    expression: string | null;
    label: string;
    /** Set when no roll is needed (automatic failure or success). */
    automatic?: boolean;
    success?: boolean;
    test?: D20Test;
}

const ABILITY_NAMES: Record<Ability, string> = {
    str: "Force",
    dex: "Dextérité",
    con: "Constitution",
    int: "Intelligence",
    wis: "Sagesse",
    cha: "Charisme",
};

export function abilityName(ability: Ability): string {
    return ABILITY_NAMES[ability];
}

/** What a token rolls to answer a request, from its saves (character sheet or creature). */
export function answerFor(
    request: CombatRequest,
    saves: Pick<Sheet, "saves">["saves"] | Record<Ability, D20Test>,
): Answer {
    if (request.kind === "death") return { expression: "1d20", label: "jet contre la mort" };
    if (request.kind === "roll") return { expression: request.expression ?? "1d20", label: request.label };
    const ability = request.kind === "concentration" ? "con" : (request.ability ?? "dex");
    const test = saves[ability];
    const what =
        request.kind === "concentration"
            ? `concentration (Constitution) DD ${request.dc ?? 10}`
            : `sauvegarde de ${abilityName(ability)} DD ${request.dc ?? 10}`;
    if (test.autoFail) return { expression: null, label: what, automatic: true, success: false, test };
    if (test.autoSucceed) return { expression: null, label: what, automatic: true, success: true, test };
    const mode = test.mode === "advantage" ? " (avantage)" : test.mode === "disadvantage" ? " (désavantage)" : "";
    return { expression: withBonus(d20Dice(test.mode), test.bonus), label: `${what}${mode}`, test };
}

/** Result of a rolled answer. */
export function resultOf(request: CombatRequest, total: number, natural: number | null, by: string): RequestResult {
    const result: RequestResult = { total, natural, by };
    if (request.kind === "save" || request.kind === "concentration") result.success = total >= (request.dc ?? 10);
    return result;
}

/** Damage a target takes from a save request: all on a failure, half or none on a success. */
export function saveDamage(damage: RequestDamage, success: boolean): DamageInstance[] {
    if (!success) return damage.instances;
    if (!damage.half) return [];
    return damage.instances.map((instance) => ({ ...instance, amount: Math.floor(instance.amount / 2) }));
}
