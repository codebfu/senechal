// Homebrew content of the campaign: room DataBlock readable by everyone, written by the DM.
// Each change is pushed into the registry of @senechal/character, used by sheets, combat and creature links.

import { CONTENT_BLOCK, type ContentPack, emptyPack, setHomebrew } from "@senechal/character";
import { watch } from "vue";

import { contentVersion } from "./contentVersion";
import { roomBlock } from "./room";

export const content = roomBlock<ContentPack>(CONTENT_BLOCK, { read: "room", write: "dm" }, () => emptyPack());

watch(
    () => content.data.value,
    (pack) => {
        setHomebrew(pack.entries);
        contentVersion.value += 1;
    },
    { immediate: true },
);
