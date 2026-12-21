import { computed } from "vue";
import { useToast } from "vue-toastification";

import type {
    TakeoverAnswer,
    TakeoverEnd,
    TakeoverInfo,
    TakeoverRequest,
    TakeoverResponse,
    TakeoverSnapshot,
    ViewAsSet,
} from "../../apiTypes";
import { socket } from "../../game/api/socket";
import { accessSystem } from "../../game/systems/access";
import { gameSystem } from "../../game/systems/game";
import { gameState } from "../../game/systems/game/state";
import { i18n } from "../../i18n";
import { coreStore } from "../../store/core";

import { takeoverState } from "./state";

const toast = useToast();
const t = i18n.global.t;

async function emit(event: string, data?: object): Promise<boolean> {
    const response = (await socket.emitWithAck(event, data)) as TakeoverResponse;
    if (response.error !== undefined && response.error !== null) {
        toast.error(response.error);
        return false;
    }
    return true;
}

// Joueur : demande en attente de sa réponse, prise de contrôle en cours
export const myPendingTakeover = computed(() =>
    takeoverState.takeovers.find(
        (takeover) => takeover.player === coreStore.state.username && takeover.status === "pending",
    ),
);
export const myActiveTakeover = computed(() =>
    takeoverState.takeovers.find(
        (takeover) => takeover.player === coreStore.state.username && takeover.status === "active",
    ),
);

// Vrai MJ, y compris pendant « voir comme » où il passe en faux joueur
export const isRealDm = computed(() => gameState.isDmOrFake.value);
// MJ : prises de contrôle qu'il a demandées, joueurs qu'il contrôle
export const myTakeovers = computed(() =>
    takeoverState.takeovers.filter((takeover) => takeover.dm === coreStore.state.username),
);
export const playersIControl = computed(() =>
    myTakeovers.value.filter((takeover) => takeover.status === "active").map((takeover) => takeover.player),
);

// Prises de contrôle que ce client a lui-même terminées : pas de notification en retour
const endedHere = new Set<number>();

function notifyChanges(previous: TakeoverInfo[], next: TakeoverInfo[]): void {
    const me = coreStore.state.username;
    for (const before of previous) {
        const after = next.find((takeover) => takeover.id === before.id);
        if (before.dm === me) {
            if (after === undefined) {
                if (endedHere.delete(before.id)) continue;
                const key = before.status === "pending" ? "refused" : "taken_back";
                toast.info(t(`senechal.takeover.notify.${key}`, { player: before.player }));
            } else if (before.status === "pending" && after.status === "active") {
                const key = after.autoGranted ? "auto_granted" : "accepted";
                toast.info(t(`senechal.takeover.notify.${key}`, { player: after.player }));
            }
        } else if (before.player === me && before.status === "active" && after === undefined) {
            // Le dernier message du journal dit qui a mis fin à la prise de contrôle
            const last = takeoverState.journal.findLast((action) => action.takeover === before.id);
            if (last !== undefined) toast.info(last.description);
        }
    }
}

export function setTakeovers(takeovers: TakeoverInfo[], notify = true): void {
    const previous = takeoverState.takeovers;
    const before = new Set(playersIControl.value);
    takeoverState.takeovers = takeovers;
    if (notify) notifyChanges(previous, takeovers);

    // Les dés du MJ vont au dernier joueur dont il a pris le contrôle ; plus de contrôle, plus de jet à son nom
    const controlled = playersIControl.value;
    if (takeoverState.rollAs !== undefined && !controlled.includes(takeoverState.rollAs)) {
        takeoverState.rollAs = undefined;
    }
    const gained = controlled.filter((player) => !before.has(player));
    if (gained.length > 0) takeoverState.rollAs = gained.at(-1);
}

export async function loadTakeovers(): Promise<void> {
    // Le serveur oublie « voir comme » à la déconnexion : on repart de la vue normale du MJ
    if (takeoverState.viewingAs !== undefined) {
        takeoverState.viewingAs = undefined;
        if (gameState.raw.isFakePlayer) gameSystem.setFakePlayer(false);
        accessSystem.refreshOwnedStates();
    }
    const snapshot = (await socket.emitWithAck("Senechal.Takeover.Get")) as TakeoverSnapshot;
    takeoverState.journal = snapshot.journal;
    takeoverState.viewedBy = snapshot.viewedBy;
    setTakeovers(snapshot.takeovers, false);
}

export async function requestTakeover(player: string): Promise<void> {
    await emit("Senechal.Takeover.Request", { player } satisfies TakeoverRequest);
}

export async function answerTakeover(id: number, accept: boolean): Promise<void> {
    await emit("Senechal.Takeover.Answer", {
        id,
        accept,
    } satisfies TakeoverAnswer);
}

// Le joueur reprend la main, ou le MJ la rend (ou annule sa demande)
export async function endTakeover(id: number): Promise<void> {
    endedHere.add(id);
    if (!(await emit("Senechal.Takeover.End", { id } satisfies TakeoverEnd))) endedHere.delete(id);
}

// « Voir comme » : le MJ passe en faux joueur, avec les accès du joueur choisi (vision, tokens)
export async function viewAs(player: string | undefined): Promise<void> {
    if (
        !(await emit("Senechal.ViewAs.Set", {
            player: player ?? null,
        } satisfies ViewAsSet))
    )
        return;
    takeoverState.viewingAs = player;
    if (gameState.raw.isFakePlayer !== (player !== undefined)) gameSystem.setFakePlayer(player !== undefined);
    accessSystem.refreshOwnedStates();
}
