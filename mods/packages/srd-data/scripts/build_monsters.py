"""Construit les monstres bilingues : profil de 5e-database + texte français du SRD 5.2.1."""

from __future__ import annotations

from match import NUMBER, dice

ABILITIES = ["strength", "dexterity", "constitution", "intelligence", "wisdom", "charisma"]
SHORT = ["str", "dex", "con", "int", "wis", "cha"]
EN_SECTIONS = {
    "traits": "special_abilities",
    "actions": "actions",
    "bonusActions": "bonus_actions",
    "reactions": "reactions",
    "legendaryActions": "legendary_actions",
}


def key_en(monster: dict):
    return (monster["hit_points"], tuple(monster[a] for a in ABILITIES))


def key_fr(monster: dict):
    abilities = monster["abilities"]
    return (monster["hp"], tuple(abilities.get(a, {}).get("score") for a in SHORT))


def build(french: list[dict], english: list[dict]) -> tuple[list[dict], list[str]]:
    problems: list[str] = []
    by_key: dict = {}
    for monster in french:
        by_key.setdefault(key_fr(monster), []).append(monster)
    chosen: dict[int, dict] = {}
    for i, en in enumerate(english):
        candidates = by_key.get(key_en(en), [])
        if len(candidates) > 1:
            # Même profil (variantes) : départage par la FP puis par l'ordre
            candidates = [c for c in candidates if c["cr"] == fraction(en["challenge_rating"])] or candidates
        if candidates:
            fr = candidates[0]
            by_key[key_fr(fr)].remove(fr)
            chosen[i] = fr
    # Second passage : profils dont une valeur diffère entre les deux sources (même FP et même CA)
    leftovers_fr = [m for group in by_key.values() for m in group]
    for i, en in enumerate(english):
        if i in chosen or en["index"].split("-")[-1] == "form" and "human" not in en["index"]:
            continue
        match = next((m for m in leftovers_fr if m["cr"] == fraction(en["challenge_rating"]) and m["ac"] == en["armor_class"][0]["value"]), None)
        if match:
            problems.append(f"rapproché par FP et CA (valeurs différentes) : {en['name']} = {match['name']}")
            leftovers_fr.remove(match)
            chosen[i] = match
    result = []
    for i, en in enumerate(english):
        fr = chosen.get(i)
        if fr is None:
            problems.append(f"sans texte français : {en['name']}")
        result.append(merge(en, fr, problems))
    # Formes des lycanthropes et du vampire : un seul profil en français, plusieurs en anglais
    forms = {"Bat": "de chauve-souris", "Mist": "de brume", "Hybrid": "hybride", "Bear": "d'ours", "Boar": "de sanglier", "Rat": "de rat", "Tiger": "de tigre", "Wolf": "de loup", "Human": "humaine", "Vampire": "vampirique"}
    base_names = {}
    for monster in result:
        if monster["name"]["fr"] and ", " in monster["name"]["en"]:
            base_names[monster["name"]["en"].split(", ")[0]] = monster["name"]["fr"]
    for monster in result:
        base, _, form = monster["name"]["en"].partition(", ")
        if form.endswith(" Form") and base in base_names:
            word = forms.get(form.removesuffix(" Form"), form)
            monster["name"]["fr"] = f"{base_names[base]} (forme {word})"
    leftovers = [m["name"] for m in leftovers_fr]
    if leftovers:
        problems.append("profils français non rapprochés : " + ", ".join(leftovers))
    return result, problems


def best_text_match(english_text: str, candidates: list[dict]) -> dict | None:
    """Nombre d'entrées différent : l'entrée française dont les nombres et les dés ressemblent le plus."""
    reference = set(NUMBER.findall(english_text)) | dice(english_text)
    if not reference:
        return None
    scored = [(len(reference & (set(NUMBER.findall(c["text"])) | dice(c["text"]))), c) for c in candidates]
    best = max(scored, key=lambda pair: pair[0], default=(0, None))
    return best[1] if best[0] >= max(2, len(reference) // 2) else None


def fraction(cr: float) -> str:
    return {0.125: "1/8", 0.25: "1/4", 0.5: "1/2"}.get(cr, str(int(cr)))


def merge(en: dict, fr: dict | None, problems: list[str]) -> dict:
    sections = {}
    for key, en_key in EN_SECTIONS.items():
        en_entries = en.get(en_key) or []
        fr_entries = (fr or {}).get("sections", {}).get(key, [])
        # Paragraphe d'introduction sans libellé (utilisations des actions légendaires)
        intro = [entry["text"] for entry in fr_entries if not entry["name"]]
        fr_entries = [entry for entry in fr_entries if entry["name"]]
        if intro:
            sections[key + "Intro"] = {"fr": " ".join(intro), "en": en.get("legendary_actions_desc")}
        if fr and len(en_entries) != len(fr_entries):
            problems.append(f"{en['name']} / {key} : {len(en_entries)} entrées en anglais, {len(fr_entries)} en français")
        entries = []
        for i, entry in enumerate(en_entries):
            if len(en_entries) == len(fr_entries):
                fr_entry = fr_entries[i]
            else:
                fr_entry = best_text_match(entry.get("desc", ""), fr_entries)
            entries.append(
                {
                    "name": {"fr": fr_entry["name"] if fr_entry else None, "en": entry["name"]},
                    "text": {"fr": fr_entry["text"] if fr_entry else None, "en": entry.get("desc", "")},
                    "attackBonus": entry.get("attack_bonus"),
                    "damage": entry.get("damage"),
                    "dc": entry.get("dc"),
                    "usage": entry.get("usage"),
                }
            )
        if entries:
            sections[key] = entries
    return {
        "id": en["index"],
        "name": {"fr": fr["name"] if fr else None, "en": en["name"]},
        "group": fr["group"] if fr else None,
        "typeLine": {"fr": fr["type"] if fr else None, "en": f"{en['size']} {en['type']}, {en['alignment']}"},
        "size": en["size"],
        "type": en["type"],
        "alignment": en["alignment"],
        "ac": en["armor_class"][0]["value"],
        "acText": {"fr": (fr or {}).get("fields", {}).get("CA")},
        "hp": en["hit_points"],
        "hpRoll": en.get("hit_points_roll"),
        "speed": en["speed"],
        "speedText": {"fr": (fr or {}).get("fields", {}).get("Vitesse")},
        "abilities": {s: en[a] for s, a in zip(SHORT, ABILITIES, strict=True)},
        "saves": {s: fr["abilities"][s]["save"] for s in SHORT} if fr and len(fr["abilities"]) == 6 else None,
        "initiative": (fr or {}).get("initiative"),
        "proficiencies": [{"id": p["proficiency"]["index"], "value": p["value"]} for p in en.get("proficiencies", [])],
        "proficiencyBonus": en.get("proficiency_bonus"),
        "vulnerabilities": en.get("damage_vulnerabilities", []),
        "resistances": en.get("damage_resistances", []),
        "immunities": en.get("damage_immunities", []),
        "conditionImmunities": [c["index"] for c in en.get("condition_immunities", [])],
        "senses": en.get("senses", {}),
        "languages": {"fr": (fr or {}).get("fields", {}).get("Langues"), "en": en.get("languages")},
        "fields": (fr or {}).get("fields", {}),
        "cr": en["challenge_rating"],
        "xp": en.get("xp"),
        "xpInLair": en.get("xp_in_lair"),
        "sections": sections,
        "page": fr["page"] if fr else None,
    }
