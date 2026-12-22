import { useToast } from "vue-toastification";

import { baseAdjust } from "../core/http";
import { socketManager } from "../core/socket";
import { i18n } from "../i18n"; // Sénéchal (C12)

import { dashboardState } from "./state";

const toast = useToast();

export const socket = socketManager.socket("/dashboard");

socket.on("disconnect", () => {
    dashboardState.adminEnabled = false;
});

socket.on("Campaign.Export.Done", (filename: string) => {
    window.open(baseAdjust(`/static/temp/${filename}.pac`));
});

socket.on("Campaign.Import.Chunk", (chunk: number) => dashboardState.chunksProcessed.add(chunk));

socket.on("Campaign.Import.Done", (data: { success: true } | { success: false; reason: string }) => {
    if (data.success) {
        toast.info(i18n.global.t("senechal.core.socket.a_campaign_import_just_finished"));
    } else {
        toast.error(i18n.global.t("senechal.core.socket.import_failed", { reason: data.reason }), {
            timeout: false,
        });
    }
});

socket.on("Admin.Enabled", (enabled: boolean) => {
    dashboardState.adminEnabled = enabled;
});
