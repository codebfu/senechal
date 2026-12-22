// Room DataBlocks of the DM tools. Public data (read by everyone) and DM-only data live in separate DataBlocks,
// so nothing secret ever reaches a player's client.

import type { RandomTable } from "@senechal/character";

import { roomBlock } from "../room";

export interface PartyMember {
    shape: string;
    name: string;
}

export const party = roomBlock<{ members: PartyMember[] }>("groupe", { read: "room", write: "dm" }, () => ({
    members: [],
}));

export const screen = roomBlock<{ notes: string }>("ecran-mj", { read: "dm", write: "dm" }, () => ({ notes: "" }));

export interface SavedEncounter {
    id: string;
    name: string;
    groups: { monster: string; count: number }[];
}

export const encounters = roomBlock<{ encounters: SavedEncounter[] }>(
    "rencontres",
    { read: "dm", write: "dm" },
    () => ({ encounters: [] }),
);

export const tables = roomBlock<{ tables: RandomTable[] }>("tables", { read: "dm", write: "dm" }, () => ({
    tables: [],
}));

export type JournalCategory = "quete" | "lieu" | "pnj" | "faction" | "seance" | "autre";

export interface JournalEntry {
    id: string;
    title: string;
    category: JournalCategory;
    text: string;
    /** Quests only. */
    status?: "active" | "done" | "failed";
    updatedAt: number;
}

export interface PublicJournal {
    entries: JournalEntry[];
    /** In-game date, free text (« 3 Mirtul 1492 »). */
    calendar: string;
    /** Next session, ISO date and time. */
    nextSession: string;
}

export const journal = roomBlock<PublicJournal>("journal", { read: "room", write: "dm" }, () => ({
    entries: [],
    calendar: "",
    nextSession: "",
}));

export const secretJournal = roomBlock<{ entries: JournalEntry[] }>("journal-mj", { read: "dm", write: "dm" }, () => ({
    entries: [],
}));

export interface Handout {
    id: string;
    title: string;
    text: string;
    image: string;
    sentAt: number;
}

export const documents = roomBlock<{ items: Handout[] }>("documents", { read: "room", write: "dm" }, () => ({
    items: [],
}));

export interface Track {
    id: string;
    name: string;
    url: string;
}

export interface Ambience {
    tracks: Track[];
    playing: { track: string; startedAt: number; loop: boolean } | null;
}

export const ambience = roomBlock<Ambience>("ambiance", { read: "room", write: "dm" }, () => ({
    tracks: [],
    playing: null,
}));

export const ALL_BLOCKS = [party, screen, encounters, tables, journal, secretJournal, documents, ambience];

export function newId(prefix: string): string {
    return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}
