import type { GlobalId } from "../../core/id";
import { socket } from "../../game/api/socket";

/** Sénéchal (C11) : personnage du joueur dans la campagne, créé par le serveur (hors de la carte) s'il n'existe pas. */
export async function getOwnCharacter(): Promise<GlobalId | undefined> {
    return ((await socket.emitWithAck("Senechal.Character.Own")) as GlobalId | null) ?? undefined;
}

/** Sénéchal: new character of the DM, off the map; undefined for players. */
export async function createCharacter(): Promise<GlobalId | undefined> {
    return ((await socket.emitWithAck("Senechal.Character.New")) as GlobalId | null) ?? undefined;
}
