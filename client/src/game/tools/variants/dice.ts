import type { Vector3 } from "@babylonjs/core/Maths/math";
import type { RollResult } from "@planarally/dice/core";
import type { DxSegment } from "@planarally/dice/systems/dx";
import tinycolor from "tinycolor2";
import { reactive } from "vue";

import type { LocalId } from "../../../core/id";
import { randomInterval } from "../../../core/utils";
import { i18n } from "../../../i18n";
import { toRollMeta, type DiceRollMeta } from "../../../senechal/dice/types";
import { takeoverState } from "../../../senechal/takeover/state";
import { ToolName } from "../../models/tools";
import type { ITool, ToolPermission } from "../../models/tools";
import { convertVariables, getDisplayExpression } from "../../systems/customData/utils";
import { diceSystem } from "../../systems/dice";
import { requestDiceRoll } from "../../systems/dice/emits";
import { DiceMathError, dxMathSyntax, resolveDiceMath } from "../../systems/dice/math";
import { type ShareResultSetting, diceState } from "../../systems/dice/state";
import { playerSettingsState } from "../../systems/settings/players/state";
import { SelectFeatures } from "../models/select";
import { Tool } from "../tool";

// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
const babMath = () => import("@babylonjs/core/Maths/math");

async function generate3dOptions(): Promise<{
    color: string;
    physics: () => {
        angular: Vector3;
        linear: Vector3;
        position: Vector3;
    };
}> {
    const targetColor = playerSettingsState.raw.rulerColour.value;
    const color = tinycolor(targetColor).toHexString();

    const xDir = Math.random();
    const yDir = Math.random();
    const side = Math.random() > 0.5;
    const signX = Math.random() > 0.5 ? 1 : -1;
    const signY = Math.random() > 0.5 ? 1 : -1;

    const w = (diceState.raw.dimensions3d.width / 2) * 0.85;
    const h = (diceState.raw.dimensions3d.height / 2) * 0.85;

    const powerScale = Math.min(diceState.raw.dimensions3d.height, diceState.raw.dimensions3d.width) * 0.025;

    const { Vector3 } = await babMath();

    // Aim from side to center
    const physics = (): { angular: Vector3; linear: Vector3; position: Vector3 } => {
        const position = new Vector3(signX * (side ? 0.9 * w : xDir * w), 4.5, signY * (side ? yDir * h : 0.9 * h));
        const linear = Vector3.Zero()
            .subtract(position)
            // Slightly deviate from center
            .add(new Vector3(randomInterval(0, 20) - 10, randomInterval(0, 5) - 2.5, randomInterval(0, 20) - 10))
            // Power up
            .multiplyByFloats(randomInterval(6, 9) * powerScale, 1, randomInterval(6, 9) * powerScale);
        const angular = new Vector3(linear.x / 2, 0, 0);
        return { angular, linear, position };
    };

    return {
        color,
        physics,
    };
}

export interface DiceRollOptions {
    // Shape that unqualified references resolve against, defaults to the focused shape
    shape?: LocalId;
    // Shown instead of the expression in the history and to other players
    label?: string;
    // Default to the player's dice tool settings
    use3d?: boolean;
    shareWith?: ShareResultSetting;
    // Sénéchal (C5) : joueurs destinataires quand shareWith vaut « players », par défaut ceux de l'outil de dés
    targets?: string[];
    // Sénéchal : jet manuel, valeurs des vrais dés pour chaque groupe de dés de l'expression
    manual?: number[][];
}

export interface DiceRoll {
    roll: RollResult<DxSegment>;
    // The expression shown in the history and to other players
    display: string;
    // The expression that was rolled, after resolving variables and math
    resolved: string;
    used3d: boolean;
    shareWith: ShareResultSetting;
    // Sénéchal (C1) : informations du jet enregistré par le serveur
    meta: DiceRollMeta;
}

class DiceTool extends Tool implements ITool {
    readonly toolName = ToolName.Dice;
    readonly toolTranslation = i18n.global.t("tool.Dice");

    state = reactive<{
        shareWithAll: boolean;
        autoRoll: boolean;
        timeouts: Record<string, number>;
    }>({
        shareWithAll: false,
        autoRoll: true,
        timeouts: {},
    });

    async onSelect(): Promise<void> {
        await diceSystem.loadSystems();
    }

    get permittedTools(): ToolPermission[] {
        return [
            {
                name: ToolName.Select,
                features: { disabled: [SelectFeatures.Resize, SelectFeatures.Rotate] },
            },
        ];
    }

    // Resolves variable references and math, giving the expression that is actually rolled
    async resolve(
        input: string,
        options: Pick<DiceRollOptions, "label" | "shape"> = {},
    ): Promise<{
        display: string;
        resolved: string;
    }> {
        if (input.trim().length === 0) {
            throw new DiceMathError(i18n.global.t("game.ui.tools.DiceTool.math_errors.empty"));
        }
        const display = options.label ?? getDisplayExpression(input);
        const resolved = await resolveDiceMath(convertVariables(input, options.shape), dxMathSyntax);
        return { display, resolved };
    }

    // Every roll made by this player goes through here, whether it comes from the dice tool UI or a mod.
    // The input can contain variable references, these are resolved before rolling.
    // Sénéchal (C1) : les dés sont tirés par le serveur, qui diffuse le résultat aux joueurs autorisés à le voir.
    async roll(input: string, options: DiceRollOptions = {}): Promise<DiceRoll> {
        const shareWith = options.shareWith ?? diceState.raw.shareResult;
        const targets = shareWith === "players" ? [...(options.targets ?? diceState.raw.shareTargets)] : [];
        const { display, resolved } = await this.resolve(input, options);

        const response = await requestDiceRoll({
            expression: resolved,
            input: display,
            shareWith,
            targets,
            manual: options.manual ?? null,
            // Sénéchal (C3) : le MJ lance au nom du joueur dont il a pris le contrôle
            asPlayer: takeoverState.rollAs ?? null,
        });
        if (response.result === undefined || response.result === null) {
            throw new DiceMathError(response.error ?? i18n.global.t("senechal.dice.server_error"));
        }
        const result = response.result;
        const roll = JSON.parse(result.roll) as RollResult<DxSegment>;

        // Sénéchal (C2) : l'animation 3D montre les faces tirées par le serveur, jamais pour un jet manuel
        let used3d = false;
        if (options.manual === undefined && (options.use3d ?? diceState.raw.dice3d !== "off")) {
            used3d = await diceSystem.animate3d(roll, await generate3dOptions());
        }

        const meta = toRollMeta(result);
        diceSystem.addToHistory(roll, result.player, { display, raw: input }, meta);
        diceState.mutableReactive.lastRoll = roll;
        diceState.mutableReactive.lastRollInput = input;

        return { roll, display, resolved, used3d, shareWith, meta };
    }
}

export const diceTool = new DiceTool();
