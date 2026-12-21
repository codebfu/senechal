"""Construit les objets magiques bilingues : valeurs de 5e-database + texte français du SRD 5.2.1."""

from __future__ import annotations

import math
import re

from match import dice, english_numbers, french_numbers, optimal, trigrams

CATEGORY = {
    "weapon": "weapons",
    "armor": "armor",
    "ring": "rings",
    "wand": "wands",
    "staff": "staffs",
    "potion": "potions",
    "wondrous-items": "wondrous-items",
    "rod": "wondrous-items",
    "scroll": "wondrous-items",
}


def slug(text: str) -> str:
    import unicodedata

    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def spell_refs(text: str, names: list[str]) -> set[str]:
    lowered = text.lower()
    return {name for name in names if re.search(rf"\b{re.escape(name)}\b", lowered)}


def score(fr: dict, en: dict, idf: dict[str, float]) -> float:
    value = 0.0
    value += 3 if CATEGORY[fr["category"]] == en["equipment_category"]["index"] else -4
    rarity = en["rarity"]["name"]
    if fr["rarity"] and (fr["rarity"] == rarity or (fr["rarity"] == "Varies" and ("," in rarity or "Varies" in rarity))):
        value += 2
    elif fr["rarity"] and fr["rarity"] in rarity:
        value += 1
    value += 1 if fr["attunement"] == en["attunement"] else -2
    shared = fr["_numbers"] & en["_numbers"]
    value += sum(idf.get(n, 1) for n in shared) - 0.3 * len(fr["_numbers"] ^ en["_numbers"])
    value += 3 * len(fr["_dice"] & en["_dice"]) - 0.5 * len(fr["_dice"] ^ en["_dice"])
    value += 4 * len(fr["_spells"] & en["_spells"]) - 1 * len(fr["_spells"] ^ en["_spells"])
    tri_fr, tri_en = fr["_tri"], en["_tri"]
    if tri_fr and tri_en:
        value += 4 * len(tri_fr & tri_en) / len(tri_fr | tri_en)
    value += -0.002 * abs(len(" ".join(fr["description"])) - len(en["desc"]) * 1.15)
    return value


def build(french: list[dict], english: list[dict], spells: list[dict], overrides: dict[str, str]) -> tuple[list[dict], list[str]]:
    fr_names = [spell["name"]["fr"].lower() for spell in spells]
    en_names = [spell["name"]["en"].lower() for spell in spells]
    to_id = {spell["name"]["fr"].lower(): spell["id"] for spell in spells} | {spell["name"]["en"].lower(): spell["id"] for spell in spells}
    for item in french:
        text = " ".join(item["description"])
        item["_numbers"] = french_numbers(text)
        item["_dice"] = dice(text)
        item["_spells"] = {to_id[n] for n in spell_refs(text, fr_names)}
        item["_tri"] = trigrams(item["name"])
    for item in english:
        text = item["desc"].split("\n", 1)[-1]
        item["_numbers"] = english_numbers(text)
        item["_dice"] = dice(text)
        item["_spells"] = {to_id[n] for n in spell_refs(text, en_names)}
        item["_tri"] = trigrams(item["name"])
    counts: dict[str, int] = {}
    for item in french:
        for n in item["_numbers"]:
            counts[n] = counts.get(n, 0) + 1
    idf = {n: math.log(len(french) / c) / 2 for n, c in counts.items()}
    # Les variantes (+1, +2, +3) partagent le texte de leur objet parent
    parents = {v["index"]: item["index"] for item in english for v in item["variants"]}
    pinned: dict[int, int] = {}
    for en_id, fr_name in overrides.items():
        j = next(j for j, item in enumerate(english) if item["index"] == en_id)
        i = next(i for i, item in enumerate(french) if item["name"] == fr_name)
        pinned[i] = j
    free_fr = [i for i in range(len(french)) if i not in pinned]
    main = [j for j, item in enumerate(english) if not item["variant"] and j not in pinned.values()]
    sub = optimal([french[i] for i in free_fr], [english[j] for j in main], lambda f, e: score(f, e, idf))
    pairs = {free_fr[i]: main[k] for i, k in sub.items()} | pinned
    by_index = {english[j]["index"]: i for i, j in pairs.items()}
    problems: list[str] = []
    by_en = {j: i for i, j in pairs.items()}
    result = []
    for j, en in enumerate(english):
        fr = french[by_en[j]] if j in by_en else None
        if fr is None and en["index"] in parents and parents[en["index"]] in by_index:
            fr = french[by_index[parents[en["index"]]]]
        if fr is None:
            problems.append(f"sans texte français : {en['name']}")
        head, _, body = en["desc"].partition("\n")
        result.append(
            {
                "id": en["index"],
                "name": {"fr": fr["name"] if fr else None, "en": en["name"]},
                "category": en["equipment_category"]["index"],
                "rarity": en["rarity"]["name"],
                "attunement": en["attunement"],
                "variant": en["variant"],
                "subtitle": {"fr": fr["subtitle"] if fr else None, "en": head.strip()},
                "description": {"fr": fr["description"] if fr else None, "en": [body.strip()]},
                "page": fr["page"] if fr else None,
            }
        )
    # Objets du SRD français absents des données anglaises : ajoutés tels quels
    matched = set(pairs)
    for i, fr in enumerate(french):
        if i not in matched:
            problems.append(f"absent des données anglaises, ajouté en français seul : {fr['name']}")
            result.append(
                {
                    "id": "fr-" + slug(fr["name"]),
                    "name": {"fr": fr["name"], "en": None},
                    "category": CATEGORY[fr["category"]],
                    "rarity": fr["rarity"],
                    "attunement": fr["attunement"],
                    "variant": False,
                    "subtitle": {"fr": fr["subtitle"], "en": None},
                    "description": {"fr": fr["description"], "en": None},
                    "page": fr["page"],
                }
            )
    for item in french + english:
        for key in ("_numbers", "_dice", "_spells", "_tri"):
            item.pop(key, None)
    # Problèmes d'égalité sans intérêt ici : un seul groupe
    return result, [p for p in problems if not p.startswith("égalité")]
