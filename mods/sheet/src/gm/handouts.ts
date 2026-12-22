// Handouts: sent to everyone (room DataBlock) or to one character (DataBlock on their token, readable by its
// owner only), so a private handout never reaches the other players.

import type { DataBlock, GlobalId } from "@planarally/mod-api";
import { computed, shallowReactive, watch } from "vue";

import { owns, writeBlock } from "../combat/store";
import { useApi } from "../state";

import { type Handout, documents, party } from "./blocks";

type Stored = { items: Handout[] } & Record<string, unknown>;

export const PRIVATE_BLOCK = "documents";

const privateBlocks = shallowReactive(new Map<string, DataBlock<Stored>>());

export interface ListedHandout extends Handout {
    /** Token of the character it was sent to, `null` for everyone. */
    to: string | null;
    toName: string;
}

export const handouts = computed<ListedHandout[]>(() => {
    const names = new Map(party.data.value.members.map((member) => [member.shape, member.name]));
    return [
        ...documents.data.value.items.map((item) => ({ ...item, to: null, toName: "Tout le monde" })),
        ...[...privateBlocks.entries()].flatMap(([shape, block]) =>
            block.reactiveData.value.items.map((item) => ({ ...item, to: shape, toName: names.get(shape) ?? "?" })),
        ),
    ].sort((a, b) => b.sentAt - a.sentAt);
});

async function loadPrivate(shape: GlobalId, isDm: boolean): Promise<void> {
    if (privateBlocks.has(shape)) return;
    if (!isDm && !(await owns(shape))) return;
    const game = useApi();
    const repr = { category: "shape" as const, name: PRIVATE_BLOCK, shape };
    const block = await game.getOrLoadDataBlock<Stored>(repr);
    if (block !== undefined) privateBlocks.set(shape, block);
}

/** Follows the private handouts of the party's tokens (all of them for the DM, owned ones for a player). */
export function watchHandouts(isDm: boolean): () => void {
    const game = useApi();
    const stopParty = watch(
        () => party.data.value.members.map((member) => member.shape),
        (shapes) => {
            for (const shape of shapes) void loadPrivate(shape as GlobalId, isDm);
        },
        { immediate: true },
    );
    // A handout sent later creates the DataBlock: the host keeps it once the creation is broadcast.
    const timer = setInterval(() => {
        for (const member of party.data.value.members) {
            if (privateBlocks.has(member.shape)) continue;
            const found = game.getDataBlock<Stored>({
                category: "shape",
                name: PRIVATE_BLOCK,
                shape: member.shape as GlobalId,
            });
            if (found !== undefined) privateBlocks.set(member.shape, found);
        }
    }, 2000);
    return () => {
        stopParty();
        clearInterval(timer);
        privateBlocks.clear();
    };
}

export function sendHandout(handout: Handout, to: string | null): void {
    if (to === null) {
        documents.write((data) => {
            data.items.push(handout);
        });
        return;
    }
    const existing = privateBlocks.get(to);
    if (existing !== undefined) {
        writeBlock<{ items: Handout[] }>(existing, (data) => {
            data.items.push(handout);
        });
        return;
    }
    const block = useApi().createDataBlock<Stored>(
        { category: "shape", name: PRIVATE_BLOCK, shape: to as GlobalId },
        { items: [handout] } as Stored,
        { createOnServer: true, access: { read: "owner", write: "dm" } },
    );
    privateBlocks.set(to, block);
}

export function deleteHandout(handout: ListedHandout): void {
    const drop = (data: { items: Handout[] }) => {
        data.items = data.items.filter((item) => item.id !== handout.id);
    };
    if (handout.to === null) documents.write(drop);
    else {
        const block = privateBlocks.get(handout.to);
        if (block !== undefined) writeBlock<{ items: Handout[] }>(block, drop);
    }
}
