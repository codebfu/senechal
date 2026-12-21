"""Génère les données du compendium bilingue (data/*.json) depuis 5e-database et le PDF français du SRD 5.2.1.

Usage : uv run --no-project --with pymupdf python build.py <dossier 5e-database> <FR_SRD_CC_v5.2.1.pdf>
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import build_equipment
import build_items
import build_monsters
import build_rules
import build_spells
import parse_items
import parse_monsters
import parse_sections
import parse_spells

OUT = Path(__file__).resolve().parent.parent / "data"
OVERRIDES = json.loads((Path(__file__).resolve().parent / "overrides.json").read_text(encoding="utf-8"))


def load_en(root: Path, name: str) -> list[dict]:
    return json.loads((root / "src" / "2024" / "en" / f"5e-SRD-{name}.json").read_text(encoding="utf-8"))


def write(name: str, data) -> None:
    OUT.mkdir(exist_ok=True)
    (OUT / f"{name}.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main() -> None:
    database, pdf = Path(sys.argv[1]), Path(sys.argv[2])
    report: dict[str, list[str]] = {}

    spells, problems = build_spells.build(parse_spells.parse(pdf), load_en(database, "Spells"))
    write("spells", spells)
    report["spells"] = [f"{len(spells)} sorts", *problems]

    monsters, problems = build_monsters.build(parse_monsters.parse(pdf), load_en(database, "Monsters"))
    write("monsters", monsters)
    report["monsters"] = [f"{len(monsters)} monstres", *problems]

    items, problems = build_items.build(parse_items.parse(pdf), load_en(database, "Magic-Items"), spells, OVERRIDES["magic-items"])
    write("magic-items", items)
    report["magicItems"] = [f"{len(items)} objets magiques", *problems]

    chapters = parse_sections.parse_all(pdf)
    write("rules", chapters)
    terms = json.loads((Path(__file__).resolve().parent / "terms.json").read_text(encoding="utf-8"))
    terms.pop("_comment", None)
    write("terms", terms)
    en_names = ["Conditions", "Feats", "Backgrounds", "Species", "Subspecies", "Traits", "Classes", "Features", "Levels"]
    rules, problems = build_rules.build(chapters, {name: load_en(database, name) for name in en_names}, terms)
    for name, data in rules.items():
        write(name, data)
    report["rules"] = [f"{len(data)} {name}" for name, data in rules.items()] + problems

    equipment, problems = build_equipment.build(pdf, chapters["equipment"], load_en(database, "Equipment"), OVERRIDES["equipment"])
    write("equipment", equipment)
    report["equipment"] = [f"{len(equipment)} objets", *problems]

    write("report", report)
    for category, lines in report.items():
        print(f"== {category}")
        for line in lines:
            print("  " + line)


if __name__ == "__main__":
    main()
