"""Objets magiques du SRD 5.2.1 en français (« Objets magiques de A à Z »)."""

from __future__ import annotations

import re
from pathlib import Path

from parse_spells import starts_paragraph
from pdf_lines import Line, join_text, read_lines

FIRST_PAGE, LAST_PAGE = 220, 266
CATEGORIES = {
    "Anneau": "ring",
    "Arme": "weapon",
    "Armure": "armor",
    "Baguette": "wand",
    "Bâton": "staff",
    "Objet merveilleux": "wondrous-items",
    "Parchemin": "scroll",
    "Potion": "potion",
    "Sceptre": "rod",
}
RARITIES = {
    "commun": "Common",
    "commune": "Common",
    "peu courant": "Uncommon",
    "peu courante": "Uncommon",
    "rare": "Rare",
    "très rare": "Very Rare",
    "légendaire": "Legendary",
    "artefact": "Artifact",
    "rareté variable": "Varies",
    "rareté selon la qualité": "Varies",
}


def is_title(line: Line, nxt: Line | None) -> bool:
    return (
        line.font.startswith("GillSans-SemiBold")
        and 11.5 <= line.size <= 12.5
        and nxt is not None
        and nxt.font.startswith("Cambria-Italic")
        and any(nxt.text.startswith(c) for c in CATEGORIES)
    )


def parse_subtitle(text: str) -> dict:
    category = next(c for c in CATEGORIES if text.startswith(c))
    lowered = text.lower()
    rarity = "Varies" if "variable" in lowered or "rareté selon" in lowered else None
    if rarity is None:
        for fr, en in sorted(RARITIES.items(), key=lambda p: -len(p[0])):
            if re.search(rf"\b{fr}\b", lowered):
                rarity = en
                break
    return {
        "category": CATEGORIES[category],
        "rarity": rarity,
        "attunement": "harmonisation" in lowered,
        "subtitle": text,
    }


def parse(pdf: Path) -> list[dict]:
    lines = read_lines(pdf, FIRST_PAGE, LAST_PAGE)
    items: list[dict] = []
    i = 0
    while i < len(lines):
        if not is_title(lines[i], lines[i + 1] if i + 1 < len(lines) else None):
            i += 1
            continue
        name = lines[i].text
        page = lines[i].page
        # Titre sur deux lignes (« Pierre de contrôle des élémentaires » / « de l'air »)
        previous = lines[i - 1] if i else None
        if previous and previous.font.startswith("GillSans-SemiBold") and 11.5 <= previous.size <= 12.5 and previous.column == lines[i].column and 0 < lines[i].y - previous.y < 18 and items and items[-1]["name"] != previous.text:
            name = previous.text + " " + name
        i += 1
        subtitle = []
        while i < len(lines) and lines[i].font.startswith("Cambria-Italic") and lines[i].size >= 9.8:
            subtitle.append(lines[i])
            i += 1
            if join_text(subtitle).endswith(")") or not join_text(subtitle).endswith(","):
                break
        item = {"name": name, **parse_subtitle(join_text(subtitle)), "page": page}
        paragraphs: list[list[Line]] = []
        while i < len(lines) and not is_title(lines[i], lines[i + 1] if i + 1 < len(lines) else None):
            line = lines[i]
            if line.size >= 17:
                break
            if starts_paragraph(line, paragraphs[-1][-1] if paragraphs else None):
                paragraphs.append([line])
            else:
                paragraphs[-1].append(line)
            i += 1
        item["description"] = [join_text(p) for p in paragraphs]
        items.append(item)
    return items


if __name__ == "__main__":
    import collections
    import json
    import sys

    result = parse(Path(sys.argv[1]))
    print(len(result), collections.Counter(r["rarity"] for r in result))
    print(json.dumps(result[:2], ensure_ascii=False, indent=1)[:1500])
