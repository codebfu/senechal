// Expressions de dés : coup critique (dés doublés) et valeurs moyennes.

const DICE = /(\d*)d(\d+)/g;

/** Coup critique 2024 : on lance deux fois les dés de dégâts de l'attaque, pas les bonus fixes. */
export function criticalDice(expression: string): string {
    return expression.replace(DICE, (_, count: string, faces: string) => `${Number(count || "1") * 2}d${faces}`);
}

/** Moyenne d'une expression simple « XdY+Z » (arrondie à l'inférieur), comme dans les profils de créatures. */
export function averageRoll(expression: string): number {
    let total = 0;
    const cleaned = expression.replace(/\s+/g, "").replace(/−/g, "-");
    for (const match of cleaned.matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g)) {
        if (match[3] !== undefined) {
            const sign = match[1] === "-" ? -1 : 1;
            total += (sign * Number(match[2] || "1") * (Number(match[3]) + 1)) / 2;
        } else if (match[5] !== undefined) total += (match[4] === "-" ? -1 : 1) * Number(match[5]);
    }
    return Math.floor(total);
}
