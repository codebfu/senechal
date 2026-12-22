// Plays the ambience chosen by the DM on every client. Each client keeps its own volume (localStorage);
// browsers only allow sound after a user gesture, so `blocked` tells the UI to offer a « play » button.

import { ref, watch } from "vue";

import { ambience } from "./blocks";

const VOLUME_KEY = "senechal.ambiance.volume";

export const volume = ref(readVolume());
export const blocked = ref(false);

let audio: HTMLAudioElement | null = null;

function readVolume(): number {
    const stored = Number(localStorage.getItem(VOLUME_KEY));
    return Number.isFinite(stored) && stored > 0 && stored <= 1 ? stored : 0.5;
}

export function trackUrl(url: string): string | null {
    return /^(https?:\/\/|\/static\/)/.test(url.trim()) ? url.trim() : null;
}

function stop(): void {
    audio?.pause();
    audio = null;
    blocked.value = false;
}

async function start(): Promise<void> {
    if (audio === null) return;
    try {
        await audio.play();
        blocked.value = false;
    } catch {
        blocked.value = true;
    }
}

/** Retries after a click when the browser refused to autoplay. */
export function resume(): void {
    void start();
}

export function watchAmbience(): () => void {
    const stopVolume = watch(volume, (value) => {
        localStorage.setItem(VOLUME_KEY, String(value));
        if (audio !== null) audio.volume = value;
    });
    const stopPlaying = watch(
        () => {
            const playing = ambience.data.value.playing;
            const track = ambience.data.value.tracks.find((item) => item.id === playing?.track);
            return playing === null || track === undefined ? null : { ...playing, url: track.url };
        },
        (playing, previous) => {
            if (playing === null) return stop();
            const url = trackUrl(playing.url);
            if (url === null) return stop();
            if (previous && previous.url === playing.url && previous.startedAt === playing.startedAt) {
                if (audio !== null) audio.loop = playing.loop;
                return;
            }
            stop();
            audio = new Audio(url);
            audio.loop = playing.loop;
            audio.volume = volume.value;
            void start();
        },
        { immediate: true },
    );
    return () => {
        stopVolume();
        stopPlaying();
        stop();
    };
}
