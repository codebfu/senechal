import { describe, expect, it } from "vitest";

import { d20Expression, damageExpression, signed } from "../src/rolls";

describe("expressions de dés", () => {
    it("d20 normal, avantage, désavantage", () => {
        expect(d20Expression({ bonus: 5, mode: "normal" })).toBe("1d20 + 5");
        expect(d20Expression({ bonus: -1, mode: "advantage" })).toBe("2d20kh1 - 1");
        expect(d20Expression({ bonus: 0, mode: "disadvantage" }, "1d4")).toBe("2d20kl1 + 1d4");
    });

    it("dégâts et bonus signés", () => {
        expect(damageExpression("2d6+3")).toBe("2d6 + 3");
        expect(damageExpression("1d4-1")).toBe("1d4 - 1");
        expect(signed(-2)).toBe("−2");
    });
});
