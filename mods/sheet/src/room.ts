// Room DataBlocks of the campaign (content, party, journal, tables, ambience…): the DM creates them,
// players load them when they can read them, or wait for their creation.

import type { DataBlock, DataBlockAccess } from "@planarally/mod-api";
import { computed, type ComputedRef, shallowRef, toRaw, type ShallowRef } from "vue";

import { useApi } from "./state";

type Stored<T> = T & Record<string, unknown>;

export interface RoomBlock<T> {
    name: string;
    block: ShallowRef<DataBlock<Stored<T>> | undefined>;
    data: ComputedRef<T>;
    init(isDm: boolean): Promise<void>;
    dispose(): void;
    /** Changes a copy of the latest data and saves it for everyone. */
    write(change: (draft: T) => T | void): void;
}

export function roomBlock<T>(name: string, access: DataBlockAccess, defaults: () => T): RoomBlock<T> {
    const block = shallowRef<DataBlock<Stored<T>>>();
    let timer: ReturnType<typeof setInterval> | undefined;
    const repr = { category: "room" as const, name };
    const fallback = defaults();
    return {
        name,
        block,
        data: computed(() => block.value?.reactiveData.value ?? fallback),
        async init(isDm: boolean): Promise<void> {
            const game = useApi();
            if (!isDm && access.read === "dm") return;
            const loaded = isDm
                ? await game.getOrLoadDataBlock<Stored<T>>(repr, {
                      createOnServer: true,
                      defaultData: () => defaults() as Stored<T>,
                      access,
                  })
                : await game.getOrLoadDataBlock<Stored<T>>(repr);
            if (loaded !== undefined) {
                block.value = loaded;
                return;
            }
            timer = setInterval(() => {
                const found = game.getDataBlock<Stored<T>>(repr);
                if (found === undefined) return;
                block.value = found;
                clearInterval(timer);
                timer = undefined;
            }, 2000);
        },
        dispose(): void {
            if (timer !== undefined) clearInterval(timer);
            timer = undefined;
            block.value = undefined;
        },
        write(change: (draft: T) => T | void): void {
            const current = block.value;
            if (current === undefined) throw new Error("Données de la campagne pas encore chargées");
            const draft = JSON.parse(JSON.stringify(toRaw(current.data))) as T;
            current.updateData((change(draft) ?? draft) as Stored<T>);
            current.sync();
        },
    };
}
