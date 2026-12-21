import type { ShapeSetBooleanValue } from "../../apiTypes";
import type { GlobalId, LocalId } from "../../core/id";
import { socket } from "../../game/api/socket";
import { getGlobalId } from "../../game/id";
import { gameState } from "../../game/systems/game/state";

import { nameLocks } from "./state";

/**
 * Sénéchal (C4) : nom de token imposé par le MJ.
 * Les propriétaires ne peuvent alors ni le changer, ni le montrer ou le cacher ; le serveur le vérifie aussi.
 */
export function isNameLocked(id: LocalId): boolean {
    const global = getGlobalId(id);
    return global !== undefined && nameLocks.has(global);
}

// Le joueur ne peut pas modifier le nom (ni sa visibilité) de ce token
export function isNameLockedForMe(id: LocalId): boolean {
    return !gameState.raw.isDm && isNameLocked(id);
}

export function applyNameLock(shape: GlobalId, locked: boolean): void {
    if (locked) nameLocks.add(shape);
    else nameLocks.delete(shape);
}

export function setNameLocked(id: LocalId, locked: boolean): void {
    const shape = getGlobalId(id);
    if (shape === undefined || !gameState.raw.isDm) return;
    applyNameLock(shape, locked);
    socket.emit("Shape.Options.NameLocked.Set", { shape, value: locked } satisfies ShapeSetBooleanValue);
}

export async function loadNameLocks(): Promise<void> {
    const locks = (await socket.emitWithAck("Senechal.NameLocks.Get")) as GlobalId[];
    nameLocks.clear();
    for (const shape of locks) nameLocks.add(shape);
}
