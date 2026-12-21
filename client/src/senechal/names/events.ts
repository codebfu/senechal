import type { ShapeSetBooleanValue } from "../../apiTypes";
import { socket } from "../../game/api/socket";

import { applyNameLock, loadNameLocks } from ".";

socket.on("Shape.Options.NameLocked.Set", (data: ShapeSetBooleanValue) => {
    applyNameLock(data.shape, data.value);
});

// À l'ouverture de la partie
socket.on("Room.Info.Set", async () => {
    try {
        await loadNameLocks();
    } catch (error) {
        console.error("Could not load the locked token names", error);
    }
});
