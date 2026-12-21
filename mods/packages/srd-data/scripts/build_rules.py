"""Classes, sous-classes, espèces, historiques, dons et états : valeurs de 5e-database + texte français du SRD 5.2.1."""

from __future__ import annotations

import re


def children(sections: list[dict], start: int) -> list[dict]:
    """Sections situées sous la section `start` (niveau strictement supérieur), dans l'ordre."""
    level = sections[start]["level"]
    result = []
    for section in sections[start + 1 :]:
        if section["level"] <= level:
            break
        result.append(section)
    return result


def find(sections: list[dict], title: str, level: int | None = None) -> int | None:
    for i, section in enumerate(sections):
        if section["title"] == title and (level is None or section["level"] == level):
            return i
    return None


def text_of(section: dict) -> list[str]:
    return section["paragraphs"]


def entry_by_title(sections: list[dict], title: str) -> dict | None:
    index = find(sections, title, 4)
    return sections[index] if index is not None else None


def feature_sections(sections: list[dict]) -> dict[int, list[dict]]:
    """« Niveau 3 : Savoir primal » → {3: [section…]} dans l'ordre du PDF."""
    result: dict[int, list[dict]] = {}
    for section in sections:
        match = re.match(r"Niveau (\d+) : (.+)", section["title"])
        if match and section["level"] == 4:
            result.setdefault(int(match.group(1)), []).append({**section, "name": match.group(2)})
    return result


def build(chapters: dict[str, list[dict]], en: dict[str, list[dict]], terms: dict) -> tuple[dict[str, list[dict]], list[str]]:
    problems: list[str] = []
    out: dict[str, list[dict]] = {}

    # États (glossaire : « Aveuglé [État] »)
    glossary = chapters["rules-glossary"]
    conditions = []
    for condition in en["Conditions"]:
        fr_name = terms["conditions"][condition["index"]]
        index = find(glossary, f"{fr_name} [État]")
        if index is None:
            problems.append(f"état introuvable dans le glossaire : {fr_name}")
        conditions.append(
            {
                "id": condition["index"],
                "name": {"fr": fr_name, "en": condition["name"]},
                "description": {"fr": glossary[index]["paragraphs"] + [p for s in children(glossary, index) for p in [s["title"], *s["paragraphs"]]] if index is not None else None, "en": [condition.get("description", "")]},
            }
        )
    out["conditions"] = conditions

    # Dons
    feats_chapter = chapters["feats"]
    feats = []
    for feat in en["Feats"]:
        fr_name = terms["feats"][feat["index"]]
        section = entry_by_title(feats_chapter, fr_name)
        if section is None:
            problems.append(f"don introuvable : {fr_name}")
        feats.append(
            {
                "id": feat["index"],
                "name": {"fr": fr_name, "en": feat["name"]},
                "type": feat.get("type"),
                "prerequisites": feat.get("prerequisites"),
                "description": {"fr": text_of(section) if section else None, "en": [feat.get("description", "")]},
            }
        )
    out["feats"] = feats

    # Historiques et espèces
    origins = chapters["character-origins"]
    for key, en_key, terms_key in (("backgrounds", "Backgrounds", "backgrounds"), ("species", "Species", "species")):
        entries = []
        for item in en[en_key]:
            fr_name = terms[terms_key][item["index"]]
            index = find(origins, fr_name, 4)
            if index is None:
                problems.append(f"{key} introuvable : {fr_name}")
            entries.append(
                {
                    "id": item["index"],
                    "name": {"fr": fr_name, "en": item["name"]},
                    "data": {k: v for k, v in item.items() if k not in ("url", "name", "index")},
                    "description": {"fr": text_of(origins[index]) if index is not None else None},
                }
            )
        out[key] = entries
    out["subspecies"] = [{"id": s["index"], "name": {"en": s["name"]}, "data": {k: v for k, v in s.items() if k not in ("url", "name", "index")}} for s in en["Subspecies"]]
    out["traits"] = [{"id": t["index"], "name": {"en": t["name"]}, "data": {k: v for k, v in t.items() if k not in ("url", "name", "index")}} for t in en["Traits"]]

    # Classes, sous-classes et aptitudes
    classes_chapter = chapters["classes"]
    features_by_owner: dict[str, list[dict]] = {}
    for feature in en["Features"]:
        owner = feature["subclass"]["index"] if feature.get("subclass") else feature["class"]["index"]
        features_by_owner.setdefault(owner, []).append(feature)
    classes, subclasses, features = [], [], []
    levels_by_class: dict[str, list[dict]] = {}
    for level in en["Levels"]:
        if level.get("class") and not level.get("subclass"):
            levels_by_class.setdefault(level["class"]["index"], []).append(level)
    for klass in en["Classes"]:
        fr_name = terms["classes"][klass["index"]]
        index = find(classes_chapter, fr_name, 2)
        if index is None:
            problems.append(f"classe introuvable : {fr_name}")
            continue
        body = children(classes_chapter, index)
        sub_index = next((i for i, s in enumerate(body) if s["title"].startswith("Sous-classe")), len(body))
        class_body, sub_body = body[:sub_index], body[sub_index:]
        classes.append(
            {
                "id": klass["index"],
                "name": {"fr": fr_name, "en": klass["name"]},
                "hitDie": klass["hit_die"],
                "primaryAbility": klass["primary_ability"],
                "savingThrows": [a["index"] for a in klass["saving_throws"]],
                "proficiencies": [p["index"] for p in klass["proficiencies"]],
                "proficiencyChoices": klass["proficiency_choices"],
                "startingEquipment": klass["starting_equipment_options"],
                "multiclassing": klass["multi_classing"],
                "spellcasting": klass.get("spellcasting"),
                "levels": [
                    {"level": l["level"], "profBonus": l["prof_bonus"], "features": [f["index"] for f in l["features"]], "classSpecific": l.get("class_specific"), "spellcasting": l.get("spellcasting")}
                    for l in sorted(levels_by_class.get(klass["index"], []), key=lambda l: l["level"])
                ],
                "intro": {"fr": classes_chapter[index]["paragraphs"] + [p for s in class_body if not s["title"].startswith("Niveau") for p in [s["title"], *s["paragraphs"]]]},
            }
        )
        features += pair_features(klass["index"], None, class_body, features_by_owner.get(klass["index"], []), problems)
        for subclass in klass["subclasses"]:
            sub_fr = terms["subclasses"][subclass["index"]]
            sub_start = next((i for i, s in enumerate(sub_body) if s["title"].endswith(sub_fr) and s["title"].startswith("Sous-classe")), None)
            if sub_start is None:
                problems.append(f"sous-classe introuvable : {sub_fr}")
                continue
            own = children(sub_body, sub_start)
            subclasses.append(
                {
                    "id": subclass["index"],
                    "class": klass["index"],
                    "name": {"fr": sub_fr, "en": subclass["name"]},
                    "intro": {"fr": sub_body[sub_start]["paragraphs"]},
                }
            )
            features += pair_features(klass["index"], subclass["index"], own, features_by_owner.get(subclass["index"], []), problems)
    out["classes"] = classes
    out["subclasses"] = subclasses
    out["features"] = features
    return out, problems


def pair_features(klass: str, subclass: str | None, sections: list[dict], english: list[dict], problems: list[str]) -> list[dict]:
    french = feature_sections(sections)
    english_by_level: dict[int, list[dict]] = {}
    for feature in english:
        level = int(feature["level"]["index"].rsplit("-", 1)[1]) if isinstance(feature["level"], dict) else feature["level"]
        english_by_level.setdefault(level, []).append(feature)
    result = []
    for level in sorted(english_by_level.keys() | french.keys()):
        en_list, fr_list = english_by_level.get(level, []), french.get(level, [])
        if len(en_list) != len(fr_list):
            problems.append(f"{subclass or klass} niveau {level} : {len(en_list)} aptitudes en anglais, {len(fr_list)} en français")
        for i, feature in enumerate(en_list):
            fr = fr_list[i] if i < len(fr_list) and len(en_list) == len(fr_list) else None
            result.append(
                {
                    "id": feature["index"],
                    "class": klass,
                    "subclass": subclass,
                    "level": level,
                    "name": {"fr": fr["name"] if fr else None, "en": feature["name"]},
                    "description": {"fr": fr["paragraphs"] if fr else None, "en": [feature["description"]]},
                }
            )
    return result
