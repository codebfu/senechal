"""Construit les sorts bilingues : valeurs de jeu de 5e-database + texte français du SRD 5.2.1."""

from __future__ import annotations

import re

from match import NUMBER, assign, dice, feet_to_m


def english_features(spell: dict) -> dict:
    rng = spell["range"]
    feet = re.match(r"(\d+) feet", rng)
    return {
        "range": feet_to_m(int(feet.group(1))) + " m" if feet else rng.lower(),
        "ritual": spell["ritual"],
        "concentration": spell["concentration"],
        "components": "".join(sorted(spell["components"])),
        "dice": dice(spell["description"] + " " + spell.get("higher_level", "")),
        "numbers": set(NUMBER.findall(spell["description"])),
    }


def french_features(spell: dict) -> dict:
    text = " ".join(spell["description"]) + " " + (spell["higherLevel"] or "")
    components = "".join(sorted(c.strip()[0] for c in re.sub(r"\(.*?\)", "", spell["components"]).split(",") if c.strip()))
    return {
        "range": spell["range"].lower(),
        "ritual": "rituel" in spell["castingTime"],
        "concentration": spell["duration"].startswith("Concentration"),
        "components": components,
        "dice": dice(text),
        "numbers": set(NUMBER.findall(" ".join(spell["description"]))),
    }


def score(fr: dict, en: dict) -> float:
    a, b = fr["_f"], en["_f"]
    value = 0.0
    value += 3 if a["range"] == b["range"] else 0
    value += 1 if a["ritual"] == b["ritual"] else -3
    value += 1 if a["concentration"] == b["concentration"] else -3
    value += 2 if a["components"] == b["components"] else 0
    value += 2 * len(a["dice"] & b["dice"]) - len(a["dice"] ^ b["dice"])
    value += 0.2 * len(a["numbers"] & b["numbers"])
    return value


def build(french: list[dict], english: list[dict]) -> tuple[list[dict], list[str]]:
    for spell in french:
        spell["_f"] = french_features(spell)
    for spell in english:
        spell["_f"] = english_features(spell)
        spell["_classes"] = sorted(c["index"] for c in spell["classes"])

    def group(entry: dict):
        if "school" in entry and isinstance(entry["school"], dict):
            return (entry["level"], entry["school"]["index"], tuple(entry["_classes"]))
        return (entry["level"], entry["school"], tuple(entry["classes"]))

    pairs, problems = assign(french, english, group, score)
    result = []
    for i, j in sorted(pairs.items(), key=lambda p: english[p[1]]["index"]):
        fr, en = french[i], english[j]
        result.append(
            {
                "id": en["index"],
                "name": {"fr": fr["name"], "en": en["name"]},
                "level": en["level"],
                "school": en["school"]["index"],
                "classes": en["_classes"],
                "ritual": en["ritual"],
                "concentration": en["concentration"],
                "components": en["components"],
                "castingTime": {"fr": fr["castingTime"], "en": en["casting_time"]},
                "range": {"fr": fr["range"], "en": en["range"]},
                "componentsText": {"fr": fr["components"], "en": ", ".join(en["components"]) + (f" ({en['material']})" if en.get("material") else "")},
                "duration": {"fr": fr["duration"], "en": en["duration"]},
                "attackType": en.get("attack_type"),
                "damage": en.get("damage"),
                "dc": en.get("dc"),
                "areaOfEffect": en.get("area_of_effect"),
                "description": {"fr": fr["description"], "en": [en["description"]]},
                "higherLevel": {"fr": fr["higherLevel"], "en": en.get("higher_level")},
                "page": fr["page"],
            }
        )
    for spell in french + english:
        spell.pop("_f", None)
        spell.pop("_classes", None)
    return result, problems
