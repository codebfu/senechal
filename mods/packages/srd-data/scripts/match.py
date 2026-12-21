"""Rapprochement des entrées françaises (PDF) avec les entrées anglaises (5e-database) par leurs valeurs de jeu."""

from __future__ import annotations

import re
from collections.abc import Callable
from itertools import permutations

DICE = re.compile(r"\b\d+d\d+\b")
NUMBER = re.compile(r"(?<![\d,])\d+(?:,\d+)?(?![\d,])")


def dice(text: str) -> set[str]:
    return set(DICE.findall(text))


def feet_to_m(feet: float) -> str:
    """5 pieds = 1,5 m dans les traductions officielles."""
    metres = feet * 0.3
    text = f"{metres:.2f}".rstrip("0").rstrip(".")
    return text.replace(".", ",")


def assign(
    french: list[dict],
    english: list[dict],
    group: Callable[[dict], object],
    score: Callable[[dict, dict], float],
) -> tuple[dict[int, int], list[str]]:
    """Associe chaque entrée française à une entrée anglaise du même groupe, en maximisant le score.

    Renvoie {indice français: indice anglais} et la liste des problèmes (groupes de tailles différentes, égalités).
    """
    problems: list[str] = []
    by_group_fr: dict[object, list[int]] = {}
    by_group_en: dict[object, list[int]] = {}
    for i, entry in enumerate(french):
        by_group_fr.setdefault(group(entry), []).append(i)
    for j, entry in enumerate(english):
        by_group_en.setdefault(group(entry), []).append(j)
    result: dict[int, int] = {}
    for key in by_group_fr.keys() | by_group_en.keys():
        fr = by_group_fr.get(key, [])
        en = by_group_en.get(key, [])
        if len(fr) != len(en):
            problems.append(f"groupe {key} : {len(fr)} en français, {len(en)} en anglais")
        pairs = sorted(((score(french[i], english[j]), i, j) for i in fr for j in en), reverse=True)
        used_fr, used_en = set(), set()
        for value, i, j in pairs:
            if i in used_fr or j in used_en:
                continue
            ties = [p for p in pairs if p[0] == value and (p[1] == i) != (p[2] == j) and p[1] not in used_fr and p[2] not in used_en]
            if ties and len(fr) > 1:
                problems.append(f"égalité pour {french[i].get('name')} : {english[j].get('name')} / " + ", ".join(english[t[2]].get("name") for t in ties if t[1] == i))
            result[i] = j
            used_fr.add(i)
            used_en.add(j)
    return result, problems


FEET = re.compile(r"(\d+(?:,\d+)?)[- ](?:feet|foot)\b")
MILES = re.compile(r"(\d+) miles?\b")


def english_numbers(text: str) -> set[str]:
    """Nombres d'un texte anglais, distances converties comme dans la traduction (pieds → mètres, milles → km)."""
    text = FEET.sub(lambda m: feet_to_m(float(m.group(1).replace(",", ""))) + " m", text.replace(",000", "000"))
    text = MILES.sub(lambda m: f"{float(m.group(1)) * 1.5:g}".replace(".", ",") + " km", text)
    return set(NUMBER.findall(text))


def french_numbers(text: str) -> set[str]:
    return set(NUMBER.findall(text.replace("\u202f", "").replace(" 000", "000")))


def trigrams(text: str) -> set[str]:
    text = re.sub(r"[^a-zàâçéèêëîïôûùüÿœ]", " ", text.lower())
    return {text[i : i + 3] for i in range(len(text) - 2) if " " not in text[i : i + 3]}


def optimal(french: list, english: list, score) -> dict[int, int]:
    """Affectation optimale (méthode hongroise) qui maximise la somme des scores."""
    import numpy as np
    from scipy.optimize import linear_sum_assignment

    matrix = np.array([[score(f, e) for e in english] for f in french])
    rows, cols = linear_sum_assignment(matrix, maximize=True)
    return {int(r): int(c) for r, c in zip(rows, cols, strict=True)}


def best_permutation(scores: list[list[float]]) -> list[int]:
    """Petits groupes : affectation exacte par permutations."""
    n = len(scores)
    return list(max(permutations(range(n)), key=lambda perm: sum(scores[i][perm[i]] for i in range(n))))
