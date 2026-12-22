// DM side of the fight: the combatants of the initiative, rolls by or for them, attacks and saves,
// damage, and the outcome of the players' answers (only the DM's client changes the tokens' state).

import type { DataBlock, GlobalId, LocalId } from "@planarally/mod-api";
import {
    type Character,
    type CombatRequest,
    type Creature,
    type DamagePart,
    type EvaluatedCreature,
    type RequestResult,
    type Tracked,
    addRequest,
    allMonsters,
    answerFor,
    appliedDamage,
    damageCharacter,
    damageCreature,
    damageFormula,
    dropConcentration,
    endTurn,
    evaluate,
    evaluateCreature,
    markApplied,
    requestId,
    resolveAttack,
    newCreature,
    resultOf,
    saveDamage,
    setCondition,
    startConcentration,
    splitDamage,
    attackMode,
    d20Dice,
    withBonus,
    unapplied,
} from "@senechal/character";
import {
    type Ability,
    type Condition,
    type D20Test,
    type DamageInstance,
    type Modifier,
    type RollMode,
    deathState,
    rollDeathSave,
    spendSlot,
} from "@senechal/rules-5e";
import { label } from "@senechal/srd-data";
import { computed, reactive, ref, shallowReactive, watch } from "vue";

import { contentVersion } from "../contentVersion";
import { conditionList, damageType } from "../labels";
import { useApi } from "../state";

import {
    type Rolled,
    answer,
    characterBlock,
    combatBlock,
    createCreatureBlock,
    combatLog,
    creatureBlock,
    isCharacter,
    rolled,
    writeBlock,
    writeLog,
} from "./store";

type Stored<T> = T & Record<string, unknown>;

type Entry =
    | { kind: "character"; block: DataBlock<Stored<Character>> }
    | { kind: "creature"; block: DataBlock<Stored<Creature>> };

const entries = shallowReactive(new Map<GlobalId, Entry>());

export interface Combatant {
    shape: GlobalId;
    localId: LocalId | undefined;
    name: string;
    initiative: number | undefined;
    active: boolean;
    kind: "character" | "creature" | "unknown";
    ac: number | null;
    hp: { current: number; max: number; temp: number } | null;
    conditions: Condition[];
    conditionRounds: Partial<Record<Condition, number>>;
    concentration: string | null;
    deathSaves: { successes: number; failures: number } | null;
    modifiers: Modifier[];
    saves: Record<Ability, D20Test> | null;
    attackedBy: RollMode;
    character?: Character;
    creature?: Creature;
    creatureSheet?: EvaluatedCreature;
}

function tokenName(localId: LocalId | undefined): string {
    if (localId === undefined) return "?";
    return useApi().systemsState.properties.readonly.data.get(localId)?.name ?? "?";
}

export const combatants = computed<Combatant[]>(() => {
    const state = useApi().systemsState.initiative.reactive;
    // Homebrew creatures and items change the values too.
    void contentVersion.value;
    return state.locationData.map((data, index) => {
        const entry = entries.get(data.globalId);
        const base = {
            shape: data.globalId,
            localId: data.localId,
            initiative: data.initiative,
            active: state.isActive && index === state.turnCounter,
        };
        if (entry?.kind === "character") {
            const character = entry.block.reactiveData.value;
            const { sheet } = evaluate(character);
            return {
                ...base,
                name: character.build.name,
                kind: "character",
                ac: sheet.ac,
                hp: character.play.hp,
                conditions: character.play.conditions,
                conditionRounds: character.play.conditionRounds ?? {},
                concentration: character.play.activeEffects.find((effect) => effect.concentration)?.name ?? null,
                deathSaves: character.play.deathSaves,
                modifiers: sheet.modifiers,
                saves: sheet.saves,
                attackedBy: sheet.attackedBy,
                character,
            };
        }
        if (entry?.kind === "creature") {
            const creature = entry.block.reactiveData.value;
            const sheet = evaluateCreature(creature);
            return {
                ...base,
                name: creature.name,
                kind: "creature",
                ac: sheet.ac,
                hp: creature.hp,
                conditions: creature.conditions,
                conditionRounds: creature.conditionRounds ?? {},
                concentration: creature.activeEffects.find((effect) => effect.concentration)?.name ?? null,
                deathSaves: null,
                modifiers: sheet.modifiers,
                saves: sheet.saves,
                attackedBy: sheet.attackedBy,
                creature,
                creatureSheet: sheet,
            };
        }
        return {
            ...base,
            name: tokenName(data.localId),
            kind: "unknown",
            ac: null,
            hp: null,
            conditions: [],
            conditionRounds: {},
            concentration: null,
            deathSaves: null,
            modifiers: [],
            saves: null,
            attackedBy: "normal",
        };
    });
});

/** Finds the character or creature DataBlock of each combatant (a creature link wins over an empty sheet). */
export async function refreshCombatants(): Promise<void> {
    const shapes = useApi().systemsState.initiative.reactive.locationData.map((data) => data.globalId);
    for (const shape of shapes) {
        if (entries.has(shape)) continue;
        await refreshShape(shape);
    }
}

export async function refreshShape(shape: GlobalId): Promise<void> {
    const creature = await creatureBlock(shape);
    if (creature !== undefined) {
        entries.set(shape, { kind: "creature", block: creature });
        return;
    }
    const character = await characterBlock(shape);
    if (character !== undefined && isCharacter(character.data))
        entries.set(shape, { kind: "character", block: character });
}

export function forgetCombatants(): void {
    entries.clear();
}

export function findCombatant(shape: GlobalId): Combatant | undefined {
    return combatants.value.find((combatant) => combatant.shape === shape);
}

// Rolls: the DM rolls for creatures; a character's player rolls, unless the DM rolls in their place.

export const notices = ref<string[]>([]);

export function notify(text: string): void {
    notices.value = [text, ...notices.value].slice(0, 40);
}

async function dmRoll(expression: string, label: string): Promise<Rolled> {
    return rolled(await useApi().dice.roll(expression, { label, shareWith: "dm" }));
}

const waiting = new Map<string, (result: RequestResult) => void>();

/** Asks the player of a character for a roll and waits for the answer. */
function requestRoll(shape: GlobalId, name: string, expression: string, label: string): Promise<Rolled> {
    const id = requestId();
    const request: CombatRequest = {
        id,
        kind: "roll",
        label,
        targets: [shape],
        names: { [shape]: name },
        expression,
        results: {},
        applied: [],
        createdAt: Date.now(),
    };
    return new Promise((resolve) => {
        waiting.set(`${id}:${shape}`, (result) => resolve({ total: result.total, natural: result.natural }));
        writeLog((log) => addRequest(log, request));
    });
}

export function rollFor(combatant: Combatant, expression: string, label: string): Promise<Rolled> {
    const full = `${combatant.name} : ${label}`;
    if (combatant.kind === "character") return requestRoll(combatant.shape, combatant.name, expression, full);
    return dmRoll(expression, full);
}

/** The DM answers in the player's place (absent player, character played by the DM). */
export async function rollInstead(request: CombatRequest, target: GlobalId): Promise<void> {
    const combatant = findCombatant(target);
    const saves = combatant?.saves;
    const plan =
        saves === null || saves === undefined
            ? { expression: request.kind === "roll" ? (request.expression ?? "1d20") : "1d20", label: request.label }
            : answerFor(request, saves);
    let result: RequestResult;
    if (plan.expression === null)
        result = { total: 0, natural: null, success: plan.success, automatic: true, by: "MJ" };
    else {
        const roll = await dmRoll(plan.expression, `${request.names[target] ?? ""} : ${plan.label}`);
        result = resultOf(request, roll.total, roll.natural, "MJ");
    }
    answer(request.id, target, result);
}

// Damage and conditions

function entryOf(shape: GlobalId): Entry | undefined {
    return entries.get(shape);
}

async function setDefeated(shape: GlobalId, defeated: boolean): Promise<void> {
    const game = useApi();
    const handle = await game.shapes.load(shape);
    if (handle === undefined) return;
    game.systems.properties.setIsDefeated(handle.id, defeated, { ui: true, server: true });
    handle.release();
}

export function applyDamage(shape: GlobalId, instances: DamageInstance[], critical = false): void {
    const entry = entryOf(shape);
    if (entry === undefined) return;
    const what = instances.map((instance) => `${instance.amount} ${damageType(instance.type)}`).join(" + ");
    if (entry.kind === "character") {
        let concentrationDc: number | null = null;
        writeBlock<Character>(entry.block, (draft) => {
            const outcome = damageCharacter(draft, instances, critical);
            concentrationDc = outcome.concentrationDc;
            notify(
                `${draft.build.name} subit ${outcome.result.total} dégâts (${what})` +
                    (outcome.state === "dead" ? " : mort" : outcome.result.hp.current === 0 ? " : à terre" : ""),
            );
            return outcome.character;
        });
        if (concentrationDc !== null)
            askSave([shape], "con", concentrationDc, "Concentration", { kind: "concentration" });
        return;
    }
    let concentrationDc: number | null = null;
    let defeated = false;
    writeBlock<Creature>(entry.block, (draft) => {
        const outcome = damageCreature(draft, instances, evaluateCreature(draft).defenses);
        concentrationDc = outcome.concentrationDc;
        defeated = outcome.defeated;
        notify(`${draft.name} subit ${outcome.result.total} dégâts (${what})${outcome.defeated ? " : vaincu" : ""}`);
        return outcome.creature;
    });
    if (defeated) void setDefeated(shape, true);
    if (concentrationDc !== null) askSave([shape], "con", concentrationDc, "Concentration", { kind: "concentration" });
}

export function changeHp(shape: GlobalId, change: (hp: Character["play"]["hp"]) => Character["play"]["hp"]): void {
    const entry = entryOf(shape);
    if (entry === undefined) return;
    if (entry.kind === "character") {
        writeBlock<Character>(entry.block, (draft) => {
            const wasDown = draft.play.hp.current === 0;
            draft.play.hp = change(draft.play.hp);
            if (wasDown && draft.play.hp.current > 0) draft.play.deathSaves = { successes: 0, failures: 0 };
        });
    } else {
        writeBlock<Creature>(entry.block, (draft) => {
            const wasDown = draft.hp.current === 0;
            draft.hp = change(draft.hp);
            if (wasDown && draft.hp.current > 0) void setDefeated(shape, false);
        });
    }
}

function changeTracked(shape: GlobalId, change: <T extends Tracked>(state: T) => T): void {
    const entry = entryOf(shape);
    if (entry === undefined) return;
    if (entry.kind === "character")
        writeBlock<Character>(entry.block, (draft) => ({ ...draft, play: change(draft.play) }));
    else writeBlock<Creature>(entry.block, (draft) => change(draft));
}

export function toggleCondition(shape: GlobalId, condition: Condition, on: boolean, rounds?: number): void {
    const combatant = findCombatant(shape);
    if (on && combatant?.creatureSheet?.conditionImmunities.includes(condition) === true) {
        notify(`${combatant.name} est immunisé contre l'état ${conditionName(condition)}`);
        return;
    }
    changeTracked(shape, (state) => setCondition(state, condition, on, rounds));
}

export function endConcentration(shape: GlobalId): void {
    changeTracked(shape, (state) => dropConcentration(state));
}

export function conditionName(id: Condition): string {
    return conditionList.find((entry) => entry.id === id)?.name ?? id;
}

// Attacks and saves

export interface AttackOption {
    name: string;
    bonus: number;
    damage: DamagePart[];
    kind: "weapon" | "spell";
}

export interface AttackLine {
    id: number;
    attacker: string;
    target: GlobalId;
    targetName: string;
    text: string;
    hit: boolean;
    critical: boolean;
    damage: DamageInstance[];
    applied: boolean;
}

export const attackLines = ref<AttackLine[]>([]);
let lineCounter = 0;

export async function attack(
    attacker: Combatant,
    option: AttackOption,
    targets: GlobalId[],
    situational: RollMode = "normal",
): Promise<void> {
    for (const shape of targets) {
        const target = findCombatant(shape);
        if (target === undefined || target.ac === null) continue;
        const mode = attackMode(attacker.modifiers, target.modifiers, option.kind, situational);
        const modeText = mode === "normal" ? "" : mode === "advantage" ? " (avantage)" : " (désavantage)";
        const roll = await rollFor(
            attacker,
            withBonus(d20Dice(mode), option.bonus),
            `${option.name}, attaque${modeText}`,
        );
        const { hit, critical } = resolveAttack(roll.natural, roll.total, target.ac);
        const line = reactive<AttackLine>({
            id: ++lineCounter,
            attacker: attacker.name,
            target: shape,
            targetName: target.name,
            text: `${attacker.name} → ${target.name} : ${option.name} ${roll.total}${roll.natural === null ? "" : ` (d20 ${roll.natural})`} contre CA ${target.ac}, ${critical ? "coup critique" : hit ? "touché" : "raté"}`,
            hit,
            critical,
            damage: [],
            applied: false,
        });
        attackLines.value = [line, ...attackLines.value].slice(0, 20);
        const parts = appliedDamage(option.damage, mode);
        if (!hit || parts.length === 0) continue;
        const damage = await rollFor(
            attacker,
            damageFormula(parts, critical),
            `${option.name}, ${critical ? "dégâts critiques" : "dégâts"}`,
        );
        line.damage = splitDamage(damage.total, parts);
        line.text += ` : ${damage.total} dégâts`;
    }
}

export function applyLine(line: AttackLine): void {
    if (line.applied) return;
    line.applied = true;
    applyDamage(line.target, line.damage, line.critical);
}

export interface SaveOptions {
    kind?: "save" | "concentration";
    damage?: { instances: DamageInstance[]; half: boolean };
    condition?: { id: Condition; rounds?: number };
}

/** Asks for a save: the DM's client rolls for creatures right away, players roll for their characters. */
export function askSave(
    targets: GlobalId[],
    ability: Ability,
    dc: number,
    label: string,
    options: SaveOptions = {},
): void {
    const request: CombatRequest = {
        id: requestId(),
        kind: options.kind ?? "save",
        label,
        targets,
        names: Object.fromEntries(targets.map((shape) => [shape, findCombatant(shape)?.name ?? "?"])),
        ability,
        dc,
        results: {},
        applied: [],
        createdAt: Date.now(),
        ...(options.damage === undefined ? {} : { damage: options.damage }),
        ...(options.condition === undefined ? {} : { condition: options.condition }),
    };
    writeLog((log) => addRequest(log, request));
    for (const shape of targets) {
        if (findCombatant(shape)?.kind !== "character") void rollInstead(request, shape);
    }
}

export async function rollDamage(roller: Combatant, parts: DamagePart[], label: string): Promise<DamageInstance[]> {
    if (parts.length === 0) return [];
    const roll = await rollFor(roller, damageFormula(parts), `${label}, dégâts`);
    return splitDamage(roll.total, parts);
}

// Initiative

export async function rollInitiative(): Promise<void> {
    const game = useApi();
    for (const combatant of combatants.value) {
        if (combatant.kind === "creature") {
            const test = combatant.creatureSheet!.initiative;
            const roll = await dmRoll(withBonus(d20Dice(test.mode), test.bonus), `${combatant.name} : initiative`);
            game.systems.initiative.setInitiative(combatant.shape, roll.total, true);
        } else if (combatant.kind === "character") {
            const test = evaluate(combatant.character!).sheet.initiative;
            const request: CombatRequest = {
                id: requestId(),
                kind: "roll",
                purpose: "initiative",
                label: `${combatant.name} : initiative`,
                targets: [combatant.shape],
                names: { [combatant.shape]: combatant.name },
                expression: withBonus(d20Dice(test.mode), test.bonus),
                results: {},
                applied: [],
                createdAt: Date.now(),
            };
            writeLog((log) => addRequest(log, request));
        }
    }
}

// Answers: the DM's client applies each result once.

const handled = new Set<string>();

function process(request: CombatRequest, target: GlobalId, result: RequestResult): void {
    const name = request.names[target] ?? "?";
    if (request.kind === "roll") {
        waiting.get(`${request.id}:${target}`)?.(result);
        waiting.delete(`${request.id}:${target}`);
        if (request.purpose === "initiative") useApi().systems.initiative.setInitiative(target, result.total, true);
        return;
    }
    if (request.kind === "death") {
        const entry = entryOf(target);
        if (entry?.kind !== "character") return;
        writeBlock<Character>(entry.block, (draft) => {
            const outcome = rollDeathSave(draft.play.deathSaves, result.natural ?? result.total);
            draft.play.deathSaves = outcome.saves;
            if (outcome.state === "revived") draft.play.hp = { ...draft.play.hp, current: 1 };
            const text = { revived: "revient à 1 PV", stable: "est stabilisé", dead: "est mort", dying: "" }[
                outcome.state
            ];
            notify(
                `${name} : jet contre la mort ${result.natural ?? result.total} (${outcome.saves.successes} réussite(s), ${outcome.saves.failures} échec(s))${text ? `, ${text}` : ""}`,
            );
        });
        return;
    }
    const success = result.success === true;
    notify(
        `${name} : ${request.label}, ${result.automatic === true ? "automatique, " : ""}${success ? "réussite" : "échec"}${result.automatic === true ? "" : ` (${result.total})`}`,
    );
    if (request.kind === "concentration") {
        if (!success) {
            endConcentration(target);
            notify(`${name} perd sa concentration`);
        }
        return;
    }
    if (request.damage !== undefined) {
        const instances = saveDamage(request.damage, success);
        if (instances.length > 0) applyDamage(target, instances);
    }
    if (!success && request.condition !== undefined) {
        toggleCondition(target, request.condition.id, true, request.condition.rounds);
    }
}

let previousActor: GlobalId | undefined;

/** Starts the DM's automation: answers to apply, end of turn durations, death saves at the start of a turn. */
export function startDmAutomation(): () => void {
    const game = useApi();
    const stopResults = watch(
        combatLog,
        (log) => {
            if (combatBlock.value === undefined) return;
            const todo = unapplied(log).filter(({ request, target }) => !handled.has(`${request.id}:${target}`));
            if (todo.length === 0) return;
            for (const { request, target } of todo) handled.add(`${request.id}:${target}`);
            // Combatants have to be known before their state can change.
            void refreshCombatants().then(() => {
                for (const { request, target, result } of todo) process(request, target as GlobalId, result);
                writeLog((latest) =>
                    todo.reduce((acc, { request, target }) => markApplied(acc, request.id, target), latest),
                );
            });
        },
        { immediate: true },
    );
    const state = game.systemsState.initiative.reactive;
    const stopTurns = watch(
        () => [state.isActive, state.roundCounter, state.turnCounter, state.locationData.length] as const,
        async ([active]) => {
            if (!active) {
                previousActor = undefined;
                return;
            }
            await refreshCombatants();
            const actor = state.locationData[state.turnCounter]?.globalId;
            if (actor === previousActor) return;
            if (previousActor !== undefined) endOfTurn(previousActor);
            previousActor = actor;
            if (actor !== undefined) startOfTurn(actor);
        },
    );
    return () => {
        stopResults();
        stopTurns();
    };
}

function endOfTurn(shape: GlobalId): void {
    const entry = entryOf(shape);
    if (entry === undefined) return;
    let ended: string[] = [];
    changeTracked(shape, (state) => {
        const outcome = endTurn(state);
        ended = outcome.ended;
        return outcome.state;
    });
    const name = findCombatant(shape)?.name ?? "?";
    for (const what of ended) {
        notify(
            `${name} : fin de ${conditionList.some((entry) => entry.id === what) ? conditionName(what as Condition) : what}`,
        );
    }
}

function startOfTurn(shape: GlobalId): void {
    const combatant = findCombatant(shape);
    if (combatant?.kind !== "character" || combatant.hp?.current !== 0) return;
    if (deathState(combatant.deathSaves!) !== "dying") return;
    const request: CombatRequest = {
        id: requestId(),
        kind: "death",
        label: "Jet contre la mort",
        targets: [shape],
        names: { [shape]: combatant.name },
        results: {},
        applied: [],
        createdAt: Date.now(),
    };
    writeLog((log) => addRequest(log, request));
    notify(`${combatant.name} est à terre : jet contre la mort demandé`);
}

// Spells

export function spendSpellSlot(shape: GlobalId, level: number): boolean {
    const entry = entryOf(shape);
    if (entry?.kind !== "character" || level === 0) return true;
    try {
        writeBlock<Character>(entry.block, (draft) => {
            draft.play = { ...draft.play, ...spendSlot(draft.play, level, evaluate(draft).sheet.spellSlots) };
        });
        return true;
    } catch (err) {
        notify(err instanceof Error ? err.message : String(err));
        return false;
    }
}

export function concentrate(shape: GlobalId, spell: string): void {
    changeTracked(shape, (state) => startConcentration(state, spell));
}

// Creatures

/** Links a token to an SRD monster: the DM types part of its name, then picks among the matches. */
/** `companion`: a familiar, mount or companion, played by the owner of the token (who can read and change it). */
export async function linkCreature(shape: GlobalId, companion = false): Promise<boolean> {
    const game = useApi();
    const query = await game.ui.modals.prompt(
        "Nom (ou partie du nom) de la créature du SRD ou du contenu maison",
        companion ? "Compagnon du joueur" : "Lier à une créature",
    );
    if (query === undefined || query.trim() === "") return false;
    const needle = normalize(query);
    const matches = allMonsters().filter(
        (monster) =>
            normalize(label(monster.name)).includes(needle) || normalize(monster.name.en ?? "").includes(needle),
    );
    if (matches.length === 0) {
        await game.ui.modals.confirm("Lier à une créature", `Aucune créature ne correspond à « ${query} ».`, {
            showNo: false,
        });
        return false;
    }
    let monster = matches[0]!;
    if (matches.length > 1) {
        const names = matches.slice(0, 40).map((entry) => `${label(entry.name)} (FP ${entry.cr})`);
        const choice = await game.ui.modals.selectionBox("Lier à une créature", names);
        if (choice === undefined || choice.length === 0) return false;
        monster = matches[names.indexOf(choice[0]!)]!;
    }
    createCreatureBlock(shape, newCreature(monster), companion);
    entries.delete(shape);
    await refreshShape(shape);
    notify(`Token lié à ${label(monster.name)} (CA ${monster.ac}, ${monster.hp} PV)`);
    return true;
}

function normalize(text: string): string {
    return text
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

export const panelOpen = ref(false);
