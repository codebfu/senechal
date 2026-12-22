import { useToast } from "vue-toastification";

import type {
    ApiDevModsActiveState,
    ApiDevModsUpdate,
    ApiModEnabled,
    ApiModForced,
    ApiModLink,
    ApiModReplace,
} from "../../../apiTypes";
import { i18n } from "../../../i18n"; // Sénéchal (C12)
import {
    applyDevModActiveState,
    forgetRoomMod,
    replaceRoomMod,
    setRoomModEnabled,
    setRoomModForced,
    syncDevMods,
} from "../../../mods";
import { socket } from "../socket";

const toast = useToast();

socket.on("Mods.Room.Replaced", (data: ApiModReplace) => {
    replaceRoomMod(data.mod).catch((error: unknown) => {
        console.error("Failed to replace mod", data.mod.tag, error);
        toast.error(i18n.global.t("senechal.core.mods.load_failed", { mod: data.mod.tag }), { timeout: false });
    });
});

socket.on("Mods.Room.Removed", (data: ApiModLink) => {
    forgetRoomMod(data).catch((error: unknown) => {
        console.error("Failed to unload mod", data.tag, error);
    });
});

socket.on("Mods.Room.SetEnabled", (data: ApiModEnabled) => {
    setRoomModEnabled(data).catch((error: unknown) => {
        console.error("Failed to set mod enabled state", data.tag, error);
    });
});

socket.on("Mods.Room.SetForced", (data: ApiModForced) => {
    setRoomModForced(data).catch((error: unknown) => {
        console.error("Failed to set mod forced state", data.tag, error);
    });
});

socket.on("Mods.Dev.ActiveState.Set", (data: ApiDevModsActiveState) => {
    applyDevModActiveState(data).catch((error: unknown) => {
        console.error("Failed to apply dev mod state", error);
    });
});

socket.on("Mods.Dev.Updated", (data: ApiDevModsUpdate) => {
    syncDevMods(data.mods, data.force ?? false).catch((error: unknown) => {
        console.error("Failed to reload dev mods", error);
        toast.error(i18n.global.t("senechal.core.mods.failed_to_reload_dev_mods"), { timeout: false });
    });
});
