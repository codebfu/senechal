// Expressions de dés envoyées au serveur (C1) depuis la fiche.

import type { D20Test } from "@senechal/rules-5e";

export function signed(value: number): string {
    return value >= 0 ? `+${value}` : `−${-value}`;
}

/** Jet d20 avec avantage (2d20kh1) ou désavantage (2d20kl1). */
export function d20Expression(test: Pick<D20Test, "bonus" | "mode">, extra = ""): string {
    const dice = test.mode === "advantage" ? "2d20kh1" : test.mode === "disadvantage" ? "2d20kl1" : "1d20";
    const bonus = test.bonus === 0 ? "" : test.bonus > 0 ? ` + ${test.bonus}` : ` - ${-test.bonus}`;
    return `${dice}${bonus}${extra ? ` + ${extra}` : ""}`;
}

export function modeLabel(mode: D20Test["mode"]): string {
    return mode === "advantage" ? " (avantage)" : mode === "disadvantage" ? " (désavantage)" : "";
}

/** « 1d8+3 » → « 1d8 + 3 », notation du serveur. */
export function damageExpression(damage: string): string {
    return damage
        .replace(/([+-])/g, " $1 ")
        .replace(/\s+/g, " ")
        .trim();
}
