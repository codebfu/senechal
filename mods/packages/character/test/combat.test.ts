import { srd } from "@senechal/srd-data";
import { describe, expect, it } from "vitest";

import {
    type CharacterBuild,
    addRequest,
    addResult,
    answerFor,
    appliedDamage,
    attackMode,
    cantripDice,
    damageCharacter,
    damageCreature,
    damageFormula,
    emptyBuild,
    emptyCombatLog,
    endTurn,
    evaluateCreature,
    healCharacter,
    markApplied,
    missingResults,
    naturalD20,
    newCharacter,
    newCreature,
    resolveAttack,
    resultOf,
    saveDamage,
    setCondition,
    spellDamage,
    splitDamage,
    startConcentration,
    unapplied,
    usableSpells,
    type CombatRequest,
} from "../src";

const monster = (id: string) => srd.monsters.find((entry) => entry.id === id)!;

function wizard(): CharacterBuild {
    return {
        ...emptyBuild("Ombre"),
        classes: [{ id: "wizard", level: 5 }],
        baseAbilities: { str: 8, dex: 14, con: 14, int: 16, wis: 12, cha: 10 },
        spells: [
            { name: "Trait de feu", srd: "fire-bolt", level: 0, source: "wizard" },
            { name: "Boule de feu", srd: "fireball", level: 3, source: "wizard", prepared: true },
            { name: "Lumière", srd: "light", level: 0, source: "wizard" },
        ],
    };
}

describe("créatures du SRD", () => {
    it("évalue le gobelin : CA, sauvegardes, actions automatisables", () => {
        const goblin = newCreature(monster("goblin-warrior"));
        expect(goblin.hp).toEqual({ current: 10, max: 10, temp: 0 });
        const evaluated = evaluateCreature(goblin);
        expect(evaluated.ac).toBe(15);
        expect(evaluated.saves.dex.bonus).toBe(2);
        expect(evaluated.initiative.bonus).toBe(2);
        const scimitar = evaluated.actions.find((action) => action.attackBonus === 4)!;
        expect(scimitar.damage[0]).toEqual({ dice: "1d6+2", type: "slashing" });
        expect(scimitar.damage[1]).toMatchObject({ dice: "1d4", type: "slashing" });
        expect(scimitar.damage[1]!.condition).toContain("Advantage");
        expect(appliedDamage(scimitar.damage, "normal")).toHaveLength(1);
        expect(appliedDamage(scimitar.damage, "advantage")).toHaveLength(2);
    });

    it("traduit les états en modificateurs : paralysé rate Force et Dextérité, attaqué avec avantage", () => {
        const goblin = setCondition(newCreature(monster("goblin-warrior")), "paralyzed", true, 2);
        const evaluated = evaluateCreature(goblin);
        expect(evaluated.saves.dex.autoFail).toBe(true);
        expect(evaluated.attackedBy).toBe("advantage");
        expect(goblin.conditionRounds).toEqual({ paralyzed: 2 });
    });

    it("lit les jets de sauvegarde et les défenses du dragon", () => {
        const dragon = evaluateCreature(newCreature(monster("adult-red-dragon")));
        expect(dragon.saves.dex.bonus).toBe(6);
        expect(dragon.defenses.immunities).toContain("fire");
        const rend = dragon.actions.find((action) => action.attackBonus === 14)!;
        expect(appliedDamage(rend.damage, "normal")).toHaveLength(2);
        const chimera = evaluateCreature(newCreature(monster("chimera")));
        const bite = chimera.actions.find((action) => action.damage.length === 2)!;
        expect(appliedDamage(bite.damage, "normal")).toEqual([{ dice: "2d6+4", type: "piercing" }]);
        const breath = dragon.actions.find((action) => action.save !== null && action.damage.length > 0)!;
        expect(breath.save).toEqual({ ability: "dex", dc: 21, half: true });
    });

    it("applique les dégâts aux créatures avec leurs défenses", () => {
        const dragon = newCreature(monster("adult-red-dragon"));
        const defenses = evaluateCreature(dragon).defenses;
        const outcome = damageCreature(
            dragon,
            [
                { amount: 30, type: "fire" },
                { amount: 10, type: "cold" },
            ],
            defenses,
        );
        expect(outcome.result.total).toBe(10);
        const goblin = newCreature(monster("goblin-warrior"));
        expect(damageCreature(goblin, [{ amount: 12, type: "slashing" }], {}).defeated).toBe(true);
    });
});

describe("attaques", () => {
    it("combine avantage et désavantage de l'attaquant et de la cible", () => {
        const blinded = evaluateCreature(setCondition(newCreature(monster("goblin-warrior")), "blinded", true));
        const prone = evaluateCreature(setCondition(newCreature(monster("goblin-warrior")), "prone", true));
        const plain = evaluateCreature(newCreature(monster("goblin-warrior")));
        expect(attackMode(plain.modifiers, blinded.modifiers)).toBe("advantage");
        expect(attackMode(blinded.modifiers, plain.modifiers)).toBe("disadvantage");
        expect(attackMode(blinded.modifiers, blinded.modifiers)).toBe("normal");
        expect(attackMode(plain.modifiers, plain.modifiers, "weapon", "advantage")).toBe("advantage");
        expect(prone.saves.dex.autoFail).toBe(false);
    });

    it("lit le d20 naturel gardé et résout touche et critique", () => {
        const parts = [
            {
                kind: "dice",
                sides: 20,
                dice: [
                    { value: 4, counted: false },
                    { value: 20, counted: true },
                ],
            },
            { kind: "number" },
        ];
        expect(naturalD20(parts)).toBe(20);
        expect(resolveAttack(20, 24, 30)).toEqual({ hit: true, critical: true });
        expect(resolveAttack(1, 30, 10).hit).toBe(false);
        expect(resolveAttack(null, 15, 15)).toEqual({ hit: true, critical: false });
    });

    it("double les dés d'un critique et répartit les dégâts entre les types", () => {
        const parts = [
            { dice: "1d10+8", type: "slashing" },
            { dice: "2d4", type: "fire" },
        ];
        expect(damageFormula(parts)).toBe("1d10 + 8 + 2d4");
        expect(damageFormula(parts, true)).toBe("2d10 + 8 + 4d4");
        const split = splitDamage(18, parts);
        expect(split.reduce((sum, part) => sum + part.amount, 0)).toBe(18);
        expect(split.map((part) => part.type)).toEqual(["slashing", "fire"]);
        expect(splitDamage(7, [{ dice: "1d8", type: "piercing" }])).toEqual([{ amount: 7, type: "piercing" }]);
    });
});

describe("personnages en combat", () => {
    it("tombe à 0, échoue aux jets contre la mort sur dégâts, revient avec des soins", () => {
        const ombre = newCharacter("c", wizard());
        const max = ombre.play.hp.max;
        const down = damageCharacter(ombre, [{ amount: max + 2, type: "slashing" }]);
        expect(down.character.play.hp.current).toBe(0);
        expect(down.state).toBe("dying");
        const crit = damageCharacter(down.character, [{ amount: 3, type: "slashing" }], true);
        expect(crit.character.play.deathSaves.failures).toBe(2);
        const dead = damageCharacter(down.character, [{ amount: max, type: "slashing" }]);
        expect(dead.state).toBe("dead");
        const healed = healCharacter(crit.character, 5);
        expect(healed.play.hp.current).toBe(5);
        expect(healed.play.deathSaves).toEqual({ successes: 0, failures: 0 });
    });

    it("demande un jet de concentration quand le personnage se concentre", () => {
        let ombre = newCharacter("c", wizard());
        expect(damageCharacter(ombre, [{ amount: 4, type: "fire" }]).concentrationDc).toBeNull();
        ombre = { ...ombre, play: startConcentration(ombre.play, "Toile d'araignée", 10) };
        expect(damageCharacter(ombre, [{ amount: 24, type: "fire" }]).concentrationDc).toBe(12);
        const again = startConcentration(ombre.play, "Flou");
        expect(again.activeEffects.filter((effect) => effect.concentration)).toHaveLength(1);
    });

    it("décompte les durées en fin de tour", () => {
        const ombre = newCharacter("c", wizard());
        let play = setCondition(ombre.play, "frightened", true, 2);
        play = startConcentration(play, "Bouclier de feu", 1);
        let turn = endTurn(play);
        expect(turn.state.conditions).toEqual(["frightened"]);
        expect(turn.ended).toEqual(["Bouclier de feu"]);
        turn = endTurn(turn.state);
        expect(turn.state.conditions).toEqual([]);
        expect(turn.ended).toEqual(["frightened"]);
    });

    it("liste les sorts utilisables et calcule leurs dégâts", () => {
        const spells = usableSpells(newCharacter("c", wizard()));
        expect(spells.map((spell) => spell.id)).toEqual(["fire-bolt", "fireball"]);
        expect(spellDamage("fire-bolt", 0, 5)).toEqual([{ dice: "2d10", type: "fire" }]);
        expect(spellDamage("fireball", 3, 5)).toEqual([{ dice: "8d6", type: "fire" }]);
        expect(spellDamage("fireball", 5, 9)[0]?.dice).toBe("10d6");
        expect(cantripDice("1d10", 17)).toBe("4d10");
    });
});

describe("demandes de jets", () => {
    const request = (patch: Partial<CombatRequest> = {}): CombatRequest => ({
        id: "r1",
        kind: "save",
        label: "Souffle",
        targets: ["a", "b"],
        names: {},
        ability: "dex",
        dc: 15,
        damage: { instances: [{ amount: 21, type: "fire" }], half: true },
        results: {},
        applied: [],
        createdAt: 0,
        ...patch,
    });

    it("prépare le jet de la cible avec ses modificateurs", () => {
        const ombre = newCharacter("c", wizard());
        const goblin = evaluateCreature(setCondition(newCreature(monster("goblin-warrior")), "paralyzed", true));
        expect(answerFor(request(), goblin.saves)).toMatchObject({ automatic: true, success: false });
        const saves = {
            ...goblin.saves,
            dex: { bonus: 2, mode: "advantage" as const, autoFail: false, autoSucceed: false },
        };
        expect(answerFor(request(), saves).expression).toBe("2d20kh1 + 2");
        expect(answerFor(request({ kind: "death" }), saves).expression).toBe("1d20");
        expect(answerFor(request({ kind: "concentration", dc: 12 }), saves).label).toContain("DD 12");
        expect(ombre.play.hp.max).toBeGreaterThan(0);
    });

    it("fusionne les réponses sans en perdre et suit ce qui est appliqué", () => {
        let log = addRequest(emptyCombatLog(), request());
        const answer = resultOf(log.requests[0]!, 16, 14, "joueur");
        expect(answer.success).toBe(true);
        const mine = new Map([["r1:a", { id: "r1", target: "a", result: answer }]]);
        expect(missingResults(log, mine)).toHaveLength(1);
        log = addResult(log, "r1", "a", answer);
        log = addResult(log, "r1", "a", { ...answer, total: 2 });
        expect(log.requests[0]!.results.a!.total).toBe(16);
        expect(missingResults(log, mine)).toHaveLength(0);
        expect(unapplied(log)).toHaveLength(1);
        log = markApplied(log, "r1", "a");
        expect(unapplied(log)).toHaveLength(0);
        expect(saveDamage(log.requests[0]!.damage!, true)).toEqual([{ amount: 10, type: "fire" }]);
        expect(saveDamage(log.requests[0]!.damage!, false)).toEqual([{ amount: 21, type: "fire" }]);
    });

    it("oublie les plus anciennes demandes terminées", () => {
        let log = emptyCombatLog();
        for (let index = 0; index < 40; index++) {
            log = addRequest(log, request({ id: `r${index}`, targets: [], results: {} }));
        }
        expect(log.requests).toHaveLength(30);
        expect(log.requests[0]!.id).toBe("r10");
    });
});
