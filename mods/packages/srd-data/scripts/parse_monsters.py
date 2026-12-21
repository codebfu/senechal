"""Profils de jeu des monstres du SRD 5.2.1 en français (« Monstres de A à Z » et « Animaux »)."""

from __future__ import annotations

import re
from pathlib import Path

from pdf_lines import Line, join_text, read_lines

FIRST_PAGE, LAST_PAGE = 272, 380
SECTIONS = {
    "Traits": "traits",
    "Actions": "actions",
    "Actions Bonus": "bonusActions",
    "Réactions": "reactions",
    "Actions Légendaires": "legendaryActions",
}
FIELDS = ["CA", "Pv", "Vitesse", "Compétences", "Vulnérabilités", "Résistances", "Immunités", "Équipement", "Sens", "Langues", "FP", "JS"]
ABILITY = re.compile(r"(For|Dex|Con|Int|Sag|Cha) (\d+) ([+−-]\d+) ([+−-]\d+)")
ABILITY_KEYS = {"For": "str", "Dex": "dex", "Con": "con", "Int": "int", "Sag": "wis", "Cha": "cha"}


def is_statblock_title(line: Line) -> bool:
    return line.font.startswith("GillSans-SemiBold") and 14 <= line.size <= 16


def number(text: str) -> int:
    return int(text.replace("−", "-"))


def parse(pdf: Path, first: int = FIRST_PAGE, last: int = LAST_PAGE) -> list[dict]:
    lines = read_lines(pdf, first, last)
    monsters: list[dict] = []
    current: dict | None = None
    field: str | None = None
    section: str | None = None
    entry: list[Line] | None = None
    group = None

    def close_entry():
        nonlocal entry
        if current is not None and entry:
            text = join_text(entry)
            name, _, rest = text.partition(". ")
            target = current["sections"].setdefault(section or "intro", [])
            label = entry[0].starts_bold() or ""
            if label and section and section != "intro":
                target.append({"name": name.strip(), "text": rest.strip()})
            elif target and section and section != "intro" and not label:
                target.append({"name": "", "text": text})
            else:
                target.append({"name": "", "text": text})
        entry = None

    for i, line in enumerate(lines):
        text = line.text
        if line.size >= 17 and line.font.startswith("GillSans-SemiBold"):
            close_entry()
            group = text if line.size < 20 else group
            continue
        if is_statblock_title(line):
            close_entry()
            if current and current.get("_title_cont") and lines[i - 1].page == line.page and abs(lines[i - 1].y - line.y) < 20 and is_statblock_title(lines[i - 1]):
                current["name"] += " " + text
                continue
            current = {"name": text, "group": group, "fields": {}, "abilities": {}, "sections": {}, "page": line.page, "_title_cont": True}
            monsters.append(current)
            field = None
            section = None
            continue
        if current is None:
            continue
        current["_title_cont"] = False
        if "type" not in current:
            current["type"] = text
            continue
        abilities = ABILITY.findall(text)
        if abilities:
            for key, score, mod, save in abilities:
                current["abilities"][ABILITY_KEYS[key]] = {"score": int(score), "mod": number(mod), "save": number(save)}
            field = None
            continue
        if text.startswith("MOD JS"):
            continue
        if line.font.startswith("GillSans") and line.size >= 11.5 and text in SECTIONS:
            close_entry()
            section = SECTIONS[text]
            field = None
            continue
        if section is None:
            label = line.starts_bold()
            key = next((f for f in FIELDS if label and label.split(" ")[0] == f), None)
            if key and line.font.startswith("Optima-Bold"):
                field = key
                current["fields"][key] = text[len(key):].strip()
            elif field:
                current["fields"][field] += " " + text
            continue
        # Entrée d'une section : libellé gras italique au début
        label = line.starts_bold()
        label_open = entry is not None and not (join_text([l for l in entry if l.starts_bold()]) or "").count(". ") and not (entry[-1].starts_bold() or "").rstrip().endswith(".") and "BoldItalic" in entry[-1].font and entry[-1].starts_bold() == entry[-1].text
        if label and "BoldItalic" in line.font and not label_open:
            close_entry()
            entry = [line]
        elif entry is not None:
            entry.append(line)
        else:
            entry = [line]
    close_entry()
    for monster in monsters:
        monster.pop("_title_cont", None)
        parse_fields(monster)
    return monsters


def parse_fields(monster: dict) -> None:
    fields = monster["fields"]
    ca = re.match(r"(\d+)(?:.*?Initiative ([+−-]\d+))?", fields.get("CA", ""))
    monster["ac"] = int(ca.group(1)) if ca else None
    if ca and ca.group(2):
        monster["initiative"] = number(ca.group(2))
    hp = re.match(r"(\d[\d ]*)", fields.get("Pv", ""))
    monster["hp"] = int(hp.group(1).replace(" ", "")) if hp else None
    cr = re.match(r"(\d+(?:/\d+)?)", fields.get("FP", ""))
    monster["cr"] = cr.group(1) if cr else None


if __name__ == "__main__":
    import json
    import sys

    result = parse(Path(sys.argv[1]))
    print(len(result))
    bad = [m["name"] for m in result if m["hp"] is None or len(m["abilities"]) != 6]
    print("incomplets", bad)
    print(json.dumps(result[0], ensure_ascii=False, indent=1)[:3000])
