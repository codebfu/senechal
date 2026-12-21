import { DxSegmentType } from "@planarally/dice/systems/dx";

import { diceSystem } from "../../game/systems/dice";
import { diceState } from "../../game/systems/dice/state";
import { diceTool } from "../../game/tools/variants/dice";

/**
 * Sénéchal : prépare un jet manuel (vrais dés).
 * L'expression est résolue pour connaître les groupes de dés, dont le joueur saisit ensuite les valeurs.
 */
export async function prepareManualRoll(input: string): Promise<void> {
    const { resolved } = await diceTool.resolve(input);
    await diceSystem.loadSystems();
    const groups = [];
    for (const part of diceState.raw.systems!["2d"].parse(resolved)) {
        if (part.type !== DxSegmentType.Die) continue;
        groups.push({ label: part.input ?? "", amount: part.amount, sides: Number.parseInt(part.die.slice(1), 10) });
    }
    if (groups.length === 0) {
        // Rien à lancer à la main (expression sans dés)
        await diceTool.roll(input, { manual: [] });
        return;
    }
    diceState.mutableReactive.manualEntry = { input, groups };
}

export async function submitManualRoll(values: number[][]): Promise<void> {
    const entry = diceState.raw.manualEntry;
    if (entry === undefined) return;
    await diceTool.roll(entry.input, { manual: values });
    diceState.mutableReactive.manualEntry = undefined;
}

export function cancelManualRoll(): void {
    const entry = diceState.raw.manualEntry;
    if (entry !== undefined) diceSystem.setInput(entry.input);
    diceState.mutableReactive.manualEntry = undefined;
}
