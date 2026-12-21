import type { RouteLocationNormalized, RouteLocationRaw } from "vue-router";

// Sénéchal (C6) : sur téléphone, la partie s'ouvre sur la page téléphone, sauf si le joueur a choisi la vue normale

const PREFERENCE_KEY = "senechal.view";

export function isPhone(): boolean {
    return window.matchMedia("(pointer: coarse) and (max-width: 820px), (pointer: coarse) and (max-height: 500px)")
        .matches;
}

export function prefersFullView(): boolean {
    return localStorage.getItem(PREFERENCE_KEY) === "full";
}

export function setPrefersFullView(full: boolean): void {
    if (full) localStorage.setItem(PREFERENCE_KEY, "full");
    else localStorage.removeItem(PREFERENCE_KEY);
}

// Garde de la route de la partie
export function phoneRedirect(to: RouteLocationNormalized): RouteLocationRaw | undefined {
    if (prefersFullView() || !isPhone()) return undefined;
    return { name: "phone", params: to.params };
}
