// Rolls and compendium links shared by the pages of the sheet.
import type { D20Test } from "@senechal/rules-5e";
import { ref } from "vue";

import { d20Expression, modeLabel } from "../rolls";
import { character, useApi } from "../state";

/** Last roll error, shown at the top of the sheet. */
export const rollError = ref("");

export async function roll(expression: string, label: string): Promise<number | null> {
    rollError.value = "";
    try {
        const outcome = await useApi().dice.roll(expression, { label: `${character.value!.build.name} : ${label}` });
        return outcome.total;
    } catch (err) {
        rollError.value = err instanceof Error ? err.message : String(err);
        return null;
    }
}

export function rollTest(test: D20Test, label: string): void {
    if (test.autoFail) {
        rollError.value = `${label} : échec automatique (état)`;
        return;
    }
    void roll(d20Expression(test), `${label}${modeLabel(test.mode)}`);
}

/** Opens a compendium entry of the SRD mod, e.g. `spell.fireball` or `feat.alert`. */
export function openRule(event: MouseEvent, id: string | undefined): void {
    if (!id) return;
    useApi().compendium.openRuleAt(`senechal.srd-2024/${id}`, event.clientX, event.clientY);
}
