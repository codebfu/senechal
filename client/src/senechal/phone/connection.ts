import type { Part, RollResult } from "@planarally/dice/core";
import {
    COMBAT_BLOCK,
    CONTENT_BLOCK,
    type CombatLog,
    type RequestResult,
    addResult,
    missingResults,
    parsePack,
    setHomebrew,
} from "@senechal/character";
import { reactive } from "vue";

import type {
    DiceHistory,
    DiceRollRequest,
    DiceRollResponse,
    DiceRollResult,
    PhoneInfo,
    TakeoverInfo,
    TakeoverResponse,
    TakeoverSnapshot,
} from "../../apiTypes";
import { createNewManager } from "../../core/socket";

// Sénéchal (C6) : connexion de la page téléphone à la partie. Elle utilise le même espace Socket.IO que la partie,
// mais avec sa propre connexion et ses seuls évènements ; elle ne demande pas la carte (`Location.Load`).

export interface PhoneRoll {
    id: number;
    player: string;
    rolledBy: string;
    input: string;
    total: string;
    details: string;
    shareWith: DiceRollResult["shareWith"];
    manual: boolean;
    /** Kept die of the first d20 group, for natural 1s and 20s. */
    natural: number | null;
}

function naturalOf(roll: RollResult<Part>): number | null {
    for (const part of roll.parts as (Part & { die?: string; output?: { roll: number; status?: string }[] })[]) {
        if (part.die !== "d20" || part.output === undefined) continue;
        const kept = part.output.find((die) => die.status === undefined || die.status === "kept");
        return kept?.roll ?? null;
    }
    return null;
}

export const phoneState = reactive({
    connected: false,
    roomName: "",
    diceEnabled: true,
    isDm: false,
    rolls: [] as PhoneRoll[],
    tokens: [] as PhoneInfo["tokens"],
    takeovers: [] as TakeoverInfo[],
    viewedBy: [] as string[],
});

const socket = createNewManager().socket("/planarally");
let username = "";

function toPhoneRoll(data: DiceRollResult): PhoneRoll {
    const roll = JSON.parse(data.roll) as RollResult<Part>;
    const details = roll.parts
        .map((part) => part.shortResult)
        .filter((text) => text !== "")
        .join(" ");
    return {
        id: data.id,
        player: data.player,
        rolledBy: data.rolledBy,
        input: data.input ?? "",
        total: roll.result,
        details,
        shareWith: data.shareWith,
        manual: data.manual ?? false,
        natural: naturalOf(roll),
    };
}

function addRoll(data: DiceRollResult): void {
    if (phoneState.rolls.some((roll) => roll.id === data.id)) return;
    phoneState.rolls.unshift(toPhoneRoll(data));
    phoneState.rolls.splice(50);
}

// À la connexion (et à la reconnexion) : campagne, tokens, historique des dés et prises de contrôle
socket.on("connect", async () => {
    phoneState.connected = true;
    try {
        const [info, history, snapshot] = await Promise.all([
            socket.emitWithAck("Senechal.Phone.Info") as Promise<PhoneInfo>,
            socket.emitWithAck("Dice.History") as Promise<DiceHistory>,
            socket.emitWithAck("Senechal.Takeover.Get") as Promise<TakeoverSnapshot>,
        ]);
        phoneState.roomName = info.room;
        phoneState.diceEnabled = info.diceEnabled;
        phoneState.isDm = info.isDm;
        phoneState.tokens = info.tokens;
        phoneState.rolls = history.rolls.map(toPhoneRoll).toReversed();
        phoneState.takeovers = snapshot.takeovers;
        phoneState.viewedBy = snapshot.viewedBy;
        await loadCombat();
        await loadContent();
    } catch (error) {
        console.error("Could not load the phone page", error);
    }
});

socket.on("disconnect", () => {
    phoneState.connected = false;
});

socket.on("Room.Features.Dice.Set", (enabled: boolean) => {
    phoneState.diceEnabled = enabled;
});

socket.on("Dice.Roll.Result", addRoll);

socket.on("Senechal.Takeover.State", (takeovers: TakeoverInfo[]) => {
    const before = new Set(phoneState.takeovers.map((takeover) => takeover.id));
    phoneState.takeovers = takeovers;
    // Une nouvelle demande du MJ fait vibrer le téléphone
    if (takeovers.some((takeover) => takeover.player === username && !before.has(takeover.id))) {
        navigator.vibrate?.([200, 100, 200]);
    }
});

socket.on("Senechal.ViewAs.State", (viewers: string[]) => {
    phoneState.viewedBy = viewers;
});

export function connectPhone(creator: string, room: string, user: string): void {
    username = user;
    socket.io.opts.query = { user: creator, room };
    socket.connect();
}

export function disconnectPhone(): void {
    socket.disconnect();
    phoneState.rolls = [];
    phoneState.tokens = [];
    phoneState.takeovers = [];
    phoneState.viewedBy = [];
}

export async function rollOnPhone(request: DiceRollRequest): Promise<PhoneRoll> {
    const response = (await socket.emitWithAck("Dice.Roll", request)) as DiceRollResponse;
    if (response.result === undefined || response.result === null) {
        throw new Error(response.error ?? "Le serveur n'a pas pu lancer les dés");
    }
    addRoll(response.result);
    return phoneState.rolls[0]!;
}

async function emitTakeover(event: string, data: object): Promise<void> {
    const response = (await socket.emitWithAck(event, data)) as TakeoverResponse;
    if (response.error !== undefined && response.error !== null) throw new Error(response.error);
}

export async function answerOnPhone(id: number, accept: boolean): Promise<void> {
    await emitTakeover("Senechal.Takeover.Answer", { id, accept });
}

export async function takeBackOnPhone(id: number): Promise<void> {
    await emitTakeover("Senechal.Takeover.End", { id });
}

// Fiche de personnage (lot 3) : DataBlock « personnage » du mod senechal.sheet, attaché au token

const SHEET = { source: "senechal.sheet", name: "personnage", category: "shape" } as const;

export const phoneSheet = reactive({ shape: "", raw: null as string | null, loaded: false });

interface DataBlockLoadResponse {
    dataBlock: { data: string };
}

export async function loadSheet(shape: string): Promise<void> {
    phoneSheet.shape = shape;
    phoneSheet.loaded = false;
    phoneSheet.raw = null;
    if (shape === "") return;
    const response = (await socket.emitWithAck("DataBlock.Load", { ...SHEET, shape })) as DataBlockLoadResponse | null;
    if (phoneSheet.shape !== shape) return;
    const data = response?.dataBlock.data;
    phoneSheet.raw = data === undefined || data === "" ? null : data;
    phoneSheet.loaded = true;
}

export function saveSheet(data: string): void {
    if (phoneSheet.shape === "" || phoneSheet.raw === null) return;
    phoneSheet.raw = data;
    socket.emit("DataBlock.Save", { ...SHEET, shape: phoneSheet.shape, data });
}

interface SavedBlock {
    source: string;
    name: string;
    category: string;
    shape?: string;
    data: string;
}

// Modification faite ailleurs (ordinateur du joueur, MJ)
socket.on("DataBlock.Saved", (block: SavedBlock) => {
    if (block.source === SHEET.source && block.name === SHEET.name && block.shape === phoneSheet.shape) {
        phoneSheet.raw = block.data;
    }
    if (block.source === COMBAT.source && block.name === COMBAT.name && block.category === COMBAT.category) {
        receiveCombat(block.data);
    }
    if (block.source === CONTENT.source && block.name === CONTENT.name && block.category === CONTENT.category) {
        receiveContent(block.data);
    }
});

socket.on("DataBlock.Created", ({ dataBlock }: { dataBlock: SavedBlock }) => {
    if (
        dataBlock.source === COMBAT.source &&
        dataBlock.name === COMBAT.name &&
        dataBlock.category === COMBAT.category
    ) {
        receiveCombat(dataBlock.data);
    }
    if (
        dataBlock.source === CONTENT.source &&
        dataBlock.name === CONTENT.name &&
        dataBlock.category === CONTENT.category
    ) {
        receiveContent(dataBlock.data);
    }
});

// Homebrew content (lot 5): room DataBlock "contenu", read so the sheet includes homebrew feats, items and spells.

const CONTENT = { source: "senechal.sheet", name: CONTENT_BLOCK, category: "room" } as const;

export const phoneContent = reactive({ version: 0 });

async function loadContent(): Promise<void> {
    const response = (await socket.emitWithAck("DataBlock.Load", CONTENT)) as DataBlockLoadResponse | null;
    const data = response?.dataBlock.data;
    if (data !== undefined && data !== "") receiveContent(data);
}

function receiveContent(data: string): void {
    try {
        setHomebrew(parsePack(data).entries);
        phoneContent.version += 1;
    } catch (error) {
        console.error("Invalid homebrew content", error);
    }
}

// Combat (lot 4) : demandes de jets du MJ, DataBlock de salle « combat » du mod senechal.sheet.
// Plusieurs clients écrivent ce DataBlock : une réponse perdue par une écriture concurrente est réécrite.

const COMBAT = { source: "senechal.sheet", name: COMBAT_BLOCK, category: "room" } as const;

export const phoneCombat = reactive({ log: null as CombatLog | null });
const answered = new Map<string, { id: string; target: string; result: RequestResult }>();

async function loadCombat(): Promise<void> {
    const response = (await socket.emitWithAck("DataBlock.Load", COMBAT)) as DataBlockLoadResponse | null;
    const data = response?.dataBlock.data;
    if (data !== undefined && data !== "") receiveCombat(data);
}

function writeCombat(log: CombatLog): void {
    phoneCombat.log = log;
    socket.emit("DataBlock.Save", { ...COMBAT, data: JSON.stringify(log) });
}

function receiveCombat(data: string): void {
    try {
        const log = JSON.parse(data) as CombatLog;
        phoneCombat.log = log;
        const missing = missingResults(log, answered);
        if (missing.length > 0) {
            writeCombat(missing.reduce((acc, entry) => addResult(acc, entry.id, entry.target, entry.result), log));
        }
    } catch (error) {
        console.error("Invalid combat data", error);
    }
}

export function answerCombat(id: string, target: string, result: RequestResult): void {
    answered.set(`${id}:${target}`, { id, target, result });
    if (phoneCombat.log !== null) writeCombat(addResult(phoneCombat.log, id, target, result));
}

export async function rollLabelled(
    expression: string,
    label: string,
    shareWith: DiceRollRequest["shareWith"],
): Promise<PhoneRoll> {
    return rollOnPhone({ expression, input: label, shareWith, targets: [] });
}
