"""Moteur de dés du serveur (modification du cœur C1).

Reprend la notation « DX » de @planarally/dice (additions, soustractions, garder / écarter, minimum / maximum)
et produit exactement la même structure de résultat (RollResult), pour que le client l'affiche sans changement.
Les dés sont tirés avec le module `secrets` (générateur cryptographiquement sûr), ou fournis par le joueur
lors d'un jet manuel (vrais dés), auquel cas chaque valeur est vérifiée.
"""

import re
import secrets
from typing import Any

# Valeurs des énumérations de @planarally/dice (Status et DxSegmentType)
STATUS_PENDING_ROLL = 1
STATUS_RESOLVED = 3
TYPE_DIE = 0
TYPE_LITERAL = 1
TYPE_OPERATOR = 2

# Limites contre les expressions abusives (aucun jet de partie n'en approche)
MAX_EXPRESSION_LENGTH = 500
MAX_DICE_PER_ROLL = 200
MAX_SIDES = 1000
MAX_LITERAL = 1_000_000

# Même expression régulière que DX.parse dans @planarally/dice
_PART = re.compile(
    r"\s*(?P<op>[+-])?\s*"
    r"(?:(?P<dice>(?P<numDice>\d+)d(?P<diceSize>\d+))"
    r"(?:(?:(?:(?P<selMod>[kpe]|(?:r[aor]))(?P<selector>[hl<>=])?)|(?P<nselMod>m[ai]))(?P<selval>\d+))?"
    r"|(?P<fixed>\d+))\s*"
)

_SELECTORS = {">": ">", "<": "<", "=": "=", "h": "highest", "l": "lowest"}

Part = dict[str, Any]


class DiceError(ValueError):
    """Expression ou valeurs manuelles invalides ; le message est affiché au joueur."""


def _bounded_int(text: str, maximum: int, what: str) -> int:
    if len(text) > 7 or int(text) > maximum:
        raise DiceError(f"{what} trop grand (maximum {maximum})")
    return int(text)


def parse(expression: str) -> list[Part]:
    """Découpe une expression en segments, comme DX.parse."""
    if len(expression) > MAX_EXPRESSION_LENGTH:
        raise DiceError(f"Expression trop longue (maximum {MAX_EXPRESSION_LENGTH} caractères)")

    parts: list[Part] = []
    position = 0
    total_dice = 0
    while position < len(expression) or not parts:
        match = _PART.match(expression, position)
        rest = expression[position:].strip()
        if match is None or match.end() == position:
            if not rest:
                raise DiceError(f"Rien à lancer dans « {expression} »")
            raise DiceError(f"« {rest} » n'est pas compris dans « {expression} »")
        groups = match.groupdict()
        if parts and groups["op"] is None:
            raise DiceError(f"« {rest} » : les éléments doivent être reliés par + ou -")
        position = match.end()

        if groups["op"] is not None:
            parts.append({"input": groups["op"], "status": STATUS_RESOLVED, "type": TYPE_OPERATOR})

        if groups["fixed"] is not None:
            value = _bounded_int(groups["fixed"], MAX_LITERAL, "Nombre")
            parts.append({"input": groups["fixed"], "status": STATUS_RESOLVED, "type": TYPE_LITERAL, "value": value})
            continue

        operator = None
        if groups["selMod"] is not None:
            if groups["selMod"] == "k":
                operator = "keep"
            elif groups["selMod"] == "p":
                operator = "drop"
            else:
                raise DiceError(
                    f"{groups['dice']}{groups['selMod']} : les relances et dés explosifs ne sont pas pris en charge"
                )
        elif groups["nselMod"] is not None:
            operator = "min" if groups["nselMod"] == "mi" else "max"

        selector = None
        if groups["selector"] is not None:
            selector = _SELECTORS[groups["selector"]]
        elif operator == "keep":
            selector = "highest"
        elif operator == "drop":
            selector = "lowest"

        sides = _bounded_int(groups["diceSize"], MAX_SIDES, "Nombre de faces")
        if sides < 1:
            raise DiceError(f"{groups['dice']} : un dé doit avoir au moins une face")
        amount = _bounded_int(groups["numDice"], MAX_DICE_PER_ROLL, "Nombre de dés")
        total_dice += amount
        if total_dice > MAX_DICE_PER_ROLL:
            raise DiceError(f"Trop de dés dans un même jet (maximum {MAX_DICE_PER_ROLL})")

        die = f"d{sides}"
        part: Part = {
            "amount": amount,
            "die": die,
            "input": f"{amount}{die}{groups['selMod'] or ''}{groups['selector'] or ''}"
            f"{groups['nselMod'] or ''}{groups['selval'] or ''}",
            "status": STATUS_PENDING_ROLL,
            "type": TYPE_DIE,
        }
        if operator is not None:
            part["operator"] = operator
        if selector is not None:
            part["selector"] = selector
        if groups["selval"] is not None:
            part["selectorValue"] = _bounded_int(groups["selval"], MAX_LITERAL, "Valeur")
        parts.append(part)
    return parts


def die_segments(parts: list[Part]) -> list[Part]:
    return [part for part in parts if part["type"] == TYPE_DIE]


def _sides(part: Part) -> int:
    return int(part["die"][1:])


def _selects(index: int, rolls: list[dict[str, Any]], part: Part) -> bool:
    value = rolls[index]["roll"]
    selector = part.get("selector")
    selector_value = part.get("selectorValue")
    if selector is None:
        return False
    if selector == "=" or selector_value is None:
        return value == selector_value
    if selector == "<":
        return value < selector_value
    if selector == ">":
        return value > selector_value
    # Tri stable (à valeur égale, le premier dé lancé l'emporte), comme toSorted en JavaScript
    ordered = sorted(range(len(rolls)), key=lambda i: rolls[i]["roll"], reverse=selector == "highest")
    return index in ordered[:selector_value]


def _evaluate(part: Part, values: list[int]) -> Part:
    operator = part.get("operator")
    limit = part.get("selectorValue")
    rolls: list[dict[str, Any]] = []
    for value in values:
        new_value = value
        if operator == "min" and value < limit:
            new_value = limit
        if operator == "max" and value > limit:
            new_value = limit
        if new_value != value:
            rolls.append({"roll": value, "status": "overridden"})
        rolls.append({"roll": new_value})
    if operator in ("keep", "drop"):
        for index, roll in enumerate(rolls):
            if _selects(index, rolls, part):
                roll["status"] = "kept" if operator == "keep" else "dropped"
    return {**part, "output": rolls, "status": STATUS_RESOLVED}


def _collect(parts: list[Part]) -> dict[str, Any]:
    total = 0
    sign = 1
    collected = []
    for part in parts:
        if part["type"] == TYPE_LITERAL:
            total += part["value"] * sign
            collected.append({**part, "shortResult": str(part["value"])})
        elif part["type"] == TYPE_OPERATOR:
            sign = 1 if part["input"] == "+" else -1
            collected.append({**part, "shortResult": part["input"]})
        else:
            subtotal = 0
            details = []
            for roll in part["output"]:
                status = roll.get("status")
                # « ~x~ » : dé qui ne compte pas ; « *x* » : dé gardé
                wrap = ""
                if status == "overridden":
                    wrap = "~"
                elif part.get("operator") == "keep":
                    if status == "kept":
                        subtotal += roll["roll"]
                        wrap = "*"
                elif part.get("operator") == "drop":
                    if status == "dropped":
                        wrap = "~"
                    else:
                        subtotal += roll["roll"]
                else:
                    subtotal += roll["roll"]
                details.append(f"{wrap}{roll['roll']}{wrap}")
            total += subtotal * sign
            collected.append({**part, "longResult": ",".join(details), "shortResult": str(subtotal)})
    return {"result": str(total), "parts": collected}


def roll(expression: str, manual: list[list[int]] | None = None) -> dict[str, Any]:
    """Lance une expression et renvoie un RollResult de @planarally/dice.

    `manual` donne, pour chaque groupe de dés de l'expression et dans l'ordre, les valeurs obtenues
    avec de vrais dés ; sans lui, le serveur tire les dés.
    """
    parts = parse(expression)
    dice = die_segments(parts)
    if manual is not None:
        if len(manual) != len(dice):
            raise DiceError(f"Il faut les valeurs de {len(dice)} groupe(s) de dés, {len(manual)} reçu(s)")
        for part, values in zip(dice, manual, strict=True):
            if len(values) != part["amount"]:
                raise DiceError(f"{part['input']} : {part['amount']} valeur(s) attendue(s), {len(values)} reçue(s)")
            sides = _sides(part)
            for value in values:
                if not 1 <= value <= sides:
                    raise DiceError(f"{part['input']} : {value} n'est pas une face d'un d{sides}")

    resolved: list[Part] = []
    dice_index = 0
    for part in parts:
        if part["type"] != TYPE_DIE:
            resolved.append(part)
            continue
        if manual is not None:
            values = list(manual[dice_index])
        else:
            values = [secrets.randbelow(_sides(part)) + 1 for _ in range(part["amount"])]
        dice_index += 1
        resolved.append(_evaluate(part, values))
    return _collect(resolved)
