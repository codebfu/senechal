// Player side of the fight: the requests aimed at the tokens the player owns, answered with their sheet.

import type { GlobalId } from "@planarally/mod-api";
import { type CombatRequest, type RequestResult, answerFor, evaluate, resultOf } from "@senechal/character";
import { computed, shallowReactive, watch } from "vue";

import { useApi } from "../state";

import { answer, characterBlock, combatLog, isCharacter, owns, rolled } from "./store";

const ownedTargets = shallowReactive(new Set<GlobalId>());
const busy = shallowReactive(new Set<string>());

export interface PendingRoll {
    key: string;
    request: CombatRequest;
    target: GlobalId;
    name: string;
}

export const pendingRolls = computed<PendingRoll[]>(() =>
    combatLog.value.requests.flatMap((request) =>
        request.targets
            .filter((target) => request.results[target] === undefined && ownedTargets.has(target as GlobalId))
            .map((target) => ({
                key: `${request.id}:${target}`,
                request,
                target: target as GlobalId,
                name: request.names[target] ?? "",
            })),
    ),
);

export function isBusy(key: string): boolean {
    return busy.has(key);
}

export function watchOwnership(): () => void {
    return watch(
        combatLog,
        (log) => {
            for (const request of log.requests) {
                for (const target of request.targets) {
                    if (request.results[target] !== undefined || ownedTargets.has(target as GlobalId)) continue;
                    void owns(target as GlobalId).then((mine) => {
                        if (mine) ownedTargets.add(target as GlobalId);
                    });
                }
            }
        },
        { immediate: true },
    );
}

/** Rolls the answer with the character's sheet (modifiers, advantage, automatic failure from conditions). */
export async function answerRequest(pending: PendingRoll): Promise<void> {
    if (busy.has(pending.key)) return;
    busy.add(pending.key);
    try {
        const block = await characterBlock(pending.target);
        const character = block?.data;
        const by = useApi().systems.players.getCurrentPlayer()?.name ?? "";
        let result: RequestResult;
        if (pending.request.kind !== "roll" && pending.request.kind !== "death" && !isCharacter(character)) {
            throw new Error("Pas de fiche de personnage pour ce token");
        }
        const plan = isCharacter(character)
            ? answerFor(pending.request, evaluate(character).sheet.saves)
            : { expression: pending.request.expression ?? "1d20", label: pending.request.label };
        if (plan.expression === null) {
            result = {
                total: 0,
                natural: null,
                success: "success" in plan ? plan.success : false,
                automatic: true,
                by,
            };
        } else {
            const label = pending.request.kind === "roll" ? plan.label : `${pending.name} : ${plan.label}`;
            const roll = rolled(await useApi().dice.roll(plan.expression, { label }));
            result = resultOf(pending.request, roll.total, roll.natural, by);
        }
        answer(pending.request.id, pending.target, result);
    } finally {
        busy.delete(pending.key);
    }
}
