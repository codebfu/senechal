"""Équipement (armes, armures, outils, matériel) : valeurs de 5e-database + noms et textes français du SRD 5.2.1."""

from __future__ import annotations

import re
from pathlib import Path

from match import english_numbers, french_numbers, optimal, trigrams
from pdf_lines import read_lines

UNITS = {"pc": 0.01, "pa": 0.1, "pe": 0.5, "po": 1, "pp": 10}
EN_UNITS = {"cp": 0.01, "sp": 0.1, "ep": 0.5, "gp": 1, "pp": 10}
DAMAGE = {"contondants": "bludgeoning", "contondant": "bludgeoning", "perforants": "piercing", "perforant": "piercing", "tranchants": "slashing", "tranchant": "slashing"}


def price(text: str) -> float | None:
    match = re.search(r"(\d[\d ]*(?:,\d+)?) (pc|pa|pe|po|pp)\b", text)
    if not match:
        return None
    return float(match.group(1).replace(" ", "").replace(",", ".")) * UNITS[match.group(2)]


def table_rows(pdf: Path, page: int) -> tuple[list[str], list[str]]:
    """Lignes de tableau d'une page : colonne de gauche (noms) et colonne de droite (poids, prix)."""
    left, right = [], []
    for line in read_lines(pdf, page, page):
        if line.font == "GillSans" and line.size < 10:
            (right if line.column == 1 else left).append(line.text)
    return left, right


def french_items(pdf: Path, chapter: list[dict]) -> list[dict]:
    items: list[dict] = []
    # Armes (page 97) : « Dague 1d4 perforants Finesse… » à gauche, « Botte Poids Prix » à droite
    left, right = table_rows(pdf, 97)
    weapons = []
    for row in left:
        match = re.match(r"(.+?) (\d+d\d+|1) (\w+)\b(.*)", row)
        if match:
            weapons.append({"name": match.group(1), "dice": match.group(2), "type": DAMAGE.get(match.group(3)), "properties": match.group(4).strip()})
        elif weapons:
            weapons[-1]["properties"] += " " + row
    prices = [r for r in right if price(r) is not None]
    for i, weapon in enumerate(weapons):
        weapon["price"] = price(prices[i]) if i < len(prices) else None
        weapon["kind"] = "weapon"
        items.append(weapon)
    # Armures (page 98) : noms à gauche, « Force Discrétion Poids Coût » à droite
    left, right = table_rows(pdf, 98)
    armors = [r for r in left if re.match(r"^[A-ZÉ]", r) and not r.startswith(("Armures", "Bouclier (")) and "Classe" not in r]
    costs = [r for r in right if price(r) is not None]
    for i, row in enumerate(armors):
        match = re.match(r"(.+?) (\d+|\+2)\b(.*)", row)
        name = match.group(1) if match else row
        items.append({"name": name, "kind": "armor", "ac": (match.group(2) if match else None), "price": price(costs[i]) if i < len(costs) else None})
    # Outils et matériel : entrées « Nom (prix) »
    for section in chapter:
        match = re.match(r"(.+?) \((.+)\)$", section["title"])
        if section["level"] == 4 and match:
            items.append({"name": match.group(1), "kind": "gear", "price": price(match.group(2)), "text": " ".join(section["paragraphs"])})
    return items


def en_price(item: dict) -> float:
    return item["cost"]["quantity"] * EN_UNITS[item["cost"]["unit"]]


def score(fr: dict, en: dict) -> float:
    value = 0.0
    categories = {c["index"] for c in en["equipment_categories"]}
    is_weapon = bool(en.get("damage"))
    is_armor = "armor" in categories
    if fr["kind"] == "weapon":
        if not is_weapon:
            return -100
        value += 5 if en["damage"]["damage_dice"] == fr["dice"] else -3
        value += 3 if en["damage"]["damage_type"]["index"] == fr["type"] else -3
        en_props = {p["index"] for p in en.get("properties", [])}
        for prop, word in (("ammunition", "Munitions"), ("thrown", "Lancer"), ("light", "Légère"), ("heavy", "Lourde"), ("finesse", "Finesse"), ("reach", "Allonge"), ("loading", "Chargement"), ("versatile", "Polyvalente"), ("two-handed", "Deux mains")):
            value += 1 if (prop in en_props) == (word in fr["properties"]) else -2
    elif fr["kind"] == "armor":
        if not is_armor:
            return -100
        ac = en["armor_class"]["base"]
        value += 5 if fr["ac"] in (str(ac), f"+{ac}") else -3
    elif is_weapon or is_armor:
        return -100
    if fr["price"] is not None and abs(fr["price"] - en_price(en)) < 1e-6:
        value += 6
    tri_fr, tri_en = trigrams(fr["name"]), trigrams(en["name"])
    if tri_fr and tri_en:
        value += 3 * len(tri_fr & tri_en) / len(tri_fr | tri_en)
    if fr.get("text") and en.get("description"):
        value += 0.5 * len(french_numbers(fr["text"]) & english_numbers(en["description"]))
    return value


def build(pdf: Path, chapter: list[dict], english: list[dict], names: dict[str, str]) -> tuple[list[dict], list[str]]:
    """Armes et armures : rapprochées par leurs valeurs (tables du PDF) ; le reste : noms imposés (overrides.json)."""
    french = [item for item in french_items(pdf, chapter) if item["kind"] != "gear"]
    gear_text = {item["name"]: item.get("text") for item in french_items(pdf, chapter) if item["kind"] == "gear"}
    pairs = optimal(french, english, score)
    by_en = {j: i for i, j in pairs.items() if score(french[i], english[j]) > 4}
    for j, en in enumerate(english):
        if en["index"] in names:
            french.append({"name": names[en["index"]], "text": gear_text.get(names[en["index"]])})
            by_en[j] = len(french) - 1
    problems = [f"{len(french)} entrées françaises lues"]
    result = []
    for j, en in enumerate(english):
        fr = french[by_en[j]] if j in by_en else None
        if fr is None:
            problems.append(f"sans nom français : {en['name']}")
        result.append(
            {
                "id": en["index"],
                "name": {"fr": fr["name"] if fr else None, "en": en["name"]},
                "categories": [c["index"] for c in en["equipment_categories"]],
                "cost": en["cost"],
                "weight": en.get("weight"),
                "damage": en.get("damage"),
                "twoHandedDamage": en.get("two_handed_damage"),
                "range": en.get("range"),
                "throwRange": en.get("throw_range"),
                "properties": [p["index"] for p in en.get("properties", [])],
                "mastery": en.get("mastery", {}).get("index") if en.get("mastery") else None,
                "armorClass": en.get("armor_class"),
                "strMinimum": en.get("str_minimum"),
                "stealthDisadvantage": en.get("stealth_disadvantage"),
                "contents": en.get("contents"),
                "description": {"fr": fr.get("text") if fr else None, "en": en.get("description")},
            }
        )
    return result, problems
