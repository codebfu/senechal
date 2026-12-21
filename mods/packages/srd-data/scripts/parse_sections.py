"""Chapitres de règles du SRD 5.2.1 en français, découpés selon leurs titres.

Chaque section a un niveau (1 : chapitre, 2 : section, 3 : sous-section, 4 : entrée), un titre et des paragraphes.
Les tableaux sont gardés ligne à ligne (une ligne de tableau = un paragraphe commençant par « | »).
"""

from __future__ import annotations

from pathlib import Path

from parse_spells import starts_paragraph
from pdf_lines import Line, join_text, read_lines

CHAPTERS = {
    "how-to-play": (5, 19),
    "character-creation": (20, 29),
    "classes": (30, 86),
    "character-origins": (87, 91),
    "feats": (92, 94),
    "equipment": (95, 110),
    "spells-rules": (111, 113),
    "rules-glossary": (187, 202),
    "gameplay-toolbox": (203, 214),
    "magic-items-rules": (215, 219),
    "monsters-rules": (267, 271),
}


def heading_level(line: Line) -> int | None:
    if not line.font.startswith("GillSans-SemiBold") or "SC700" in line.font:
        return None
    if line.size >= 24:
        return 1
    if line.size >= 17:
        return 2
    if line.size >= 13.5:
        return 3
    if line.size >= 11.5:
        return 4
    return None


def is_table_line(line: Line) -> bool:
    return line.font.startswith("GillSans") and heading_level(line) is None and line.size < 11


def parse(pdf: Path, first: int, last: int) -> list[dict]:
    sections: list[dict] = []
    current = {"level": 1, "title": "", "paragraphs": [], "page": first}
    paragraph: list[Line] = []

    def flush():
        nonlocal paragraph
        if paragraph:
            text = join_text(paragraph)
            if paragraph[0].font.startswith("GillSans") and not paragraph[0].font.startswith("GillSans-SemiBold-SC"):
                text = "| " + text
            current["paragraphs"].append(text)
        paragraph = []

    lines = read_lines(pdf, first, last)
    for i, line in enumerate(lines):
        level = heading_level(line)
        if level is not None:
            previous = lines[i - 1] if i else None
            # Titre sur deux lignes
            if previous is not None and heading_level(previous) == level and not current["paragraphs"] and not paragraph and current["level"] == level and 0 < line.y - previous.y < line.size * 1.6:
                current["title"] += " " + line.text
                continue
            flush()
            if current["title"] or current["paragraphs"]:
                sections.append(current)
            current = {"level": level, "title": line.text, "paragraphs": [], "page": line.page}
            continue
        if is_table_line(line):
            flush()
            paragraph = [line]
            flush()
            continue
        if paragraph and not starts_paragraph(line, paragraph[-1]):
            paragraph.append(line)
        else:
            flush()
            paragraph = [line]
    flush()
    sections.append(current)
    return sections


def parse_all(pdf: Path) -> dict[str, list[dict]]:
    return {name: parse(pdf, first, last) for name, (first, last) in CHAPTERS.items()}


if __name__ == "__main__":
    import sys

    for section in parse(Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])):
        print("#" * section["level"], section["title"], f"(p{section['page']}, {len(section['paragraphs'])} §)")
