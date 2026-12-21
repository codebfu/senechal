"""Sorts du SRD 5.2.1 en français (chapitre « Sorts », description des sorts)."""

from __future__ import annotations

import re
from pathlib import Path

from pdf_lines import Line, join_text, read_lines

FIRST_PAGE, LAST_PAGE = 114, 186

SCHOOLS = {
    "Abjuration": "abjuration",
    "Divination": "divination",
    "Enchantement": "enchantment",
    "Évocation": "evocation",
    "Illusion": "illusion",
    "Invocation": "conjuration",
    "Nécromancie": "necromancy",
    "Transmutation": "transmutation",
}
CLASSES = {
    "Barde": "bard",
    "Clerc": "cleric",
    "Druide": "druid",
    "Ensorceleur": "sorcerer",
    "Guerrier": "fighter",
    "Magicien": "wizard",
    "Moine": "monk",
    "Occultiste": "warlock",
    "Paladin": "paladin",
    "Rôdeur": "ranger",
    "Roublard": "rogue",
    "Barbare": "barbarian",
}
FIELDS = {
    "Temps d'incantation": "castingTime",
    "Portée": "range",
    "Composantes": "components",
    "Durée": "duration",
}


def is_title(line: Line) -> bool:
    return line.font.startswith("GillSans-SemiBold") and 11.5 <= line.size <= 12.5


def parse_subtitle(text: str) -> dict:
    """« Transmutation du 2e niveau (Barde, Druide) » ou « Sort mineur d'évocation (Magicien) »."""
    match = re.match(r"(.+?) \((.+)\)$", text)
    if not match:
        raise ValueError(f"Sous-titre de sort inattendu : {text}")
    head, classes = match.groups()
    level_match = re.match(r"(\w+) du (\d+)(?:e|er) niveau", head)
    if level_match:
        school, level = level_match.group(1), int(level_match.group(2))
    else:
        # « Évocation mineure » : sort mineur (niveau 0)
        cantrip = re.match(r"(\w+) mineure?$", head)
        if not cantrip:
            raise ValueError(f"Sous-titre de sort inattendu : {text}")
        level = 0
        school = cantrip.group(1)
    if school not in SCHOOLS:
        raise ValueError(f"École inconnue : {school} ({text})")
    return {
        "level": level,
        "school": SCHOOLS[school],
        "classes": sorted(CLASSES[c.strip()] for c in classes.split(",")),
    }


def parse(pdf: Path) -> list[dict]:
    lines = read_lines(pdf, FIRST_PAGE, LAST_PAGE)
    spells: list[dict] = []
    i = 0
    while i < len(lines):
        line = lines[i]
        nxt = lines[i + 1] if i + 1 < len(lines) else None
        if not (is_title(line) and nxt is not None and nxt.font.startswith("Cambria-Italic")):
            i += 1
            continue
        name = line.text
        i += 1
        subtitle = []
        while i < len(lines) and lines[i].font.startswith("Cambria-Italic") and not subtitle_done(subtitle):
            subtitle.append(lines[i])
            i += 1
        spell = {"name": name, **parse_subtitle(join_text(subtitle))}
        fields: dict[str, list[Line]] = {}
        current_field = None
        paragraphs: list[list[Line]] = []
        while i < len(lines):
            line = lines[i]
            nxt = lines[i + 1] if i + 1 < len(lines) else None
            if is_title(line) and nxt is not None and nxt.font.startswith("Cambria-Italic"):
                break
            if line.size >= 17:  # titre de chapitre ou de section
                break
            label = line.starts_bold()
            field = next((f for f in FIELDS if label and line.font.startswith("GillSans") and label.startswith(f)), None)
            if field:
                current_field = field
                fields[field] = [line]
            elif line.font == "GillSans" and current_field:
                fields[current_field].append(line)
            else:
                current_field = None
                if starts_paragraph(line, paragraphs[-1][-1] if paragraphs else None):
                    paragraphs.append([line])
                else:
                    paragraphs[-1].append(line)
            i += 1
        for field, key in FIELDS.items():
            text = join_text(fields.get(field, []))
            spell[key] = re.sub(rf"^{re.escape(field)} ?: ?", "", text)
        description, higher = [], None
        for paragraph in paragraphs:
            text = join_text(paragraph)
            if text.startswith("Emplacement de niveau supérieur.") or text.startswith("Amélioration de sort mineur"):
                higher = text
            else:
                description.append(text)
        spell["description"] = description
        spell["higherLevel"] = higher
        spell["page"] = lines[i - 1].page if i else FIRST_PAGE
        spells.append(spell)
    return spells


def starts_paragraph(line: Line, previous: Line | None) -> bool:
    """Nouveau paragraphe : retrait de première ligne, libellé en gras, titre, ou changement de style."""
    if previous is None or line.size > 10.5 or previous.size > 10.5:
        return True
    if line.font.split("-")[0] != previous.font.split("-")[0]:
        return True
    if line.starts_bold() and ("Bold" in line.font):
        return True
    base = 63 if line.column == 0 else 313
    indented = line.x > base + 5
    # Retrait suspendu (suite d'un paragraphe à libellé) : la ligne précédente n'a pas fini sa phrase
    return indented and previous.text.rstrip()[-1:] in ".:;!?)»"


def subtitle_done(subtitle: list[Line]) -> bool:
    return bool(subtitle) and join_text(subtitle).endswith(")")


if __name__ == "__main__":
    import json
    import sys

    result = parse(Path(sys.argv[1]))
    print(len(result))
    print(json.dumps(result[:3], ensure_ascii=False, indent=1))
