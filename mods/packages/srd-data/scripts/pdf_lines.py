"""Lecture du PDF du SRD 5.2.1 en français : lignes dans l'ordre de lecture, avec leur style.

Le PDF est mis en page sur deux colonnes ; chaque ligne garde ses fragments (police, taille, gras, italique)
pour que les parseurs par catégorie reconnaissent titres, libellés en gras et texte courant.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

import pymupdf

# Espaces insécables du PDF (avant « : », entre nombre et unité…) : remplacés par des espaces ordinaires
SPACES = str.maketrans({"\u00a0": " ", "\u202f": " ", "\u2009": " ", "\t": " "})
# Milieu de page : au-delà, la ligne est dans la colonne de droite
COLUMN_SPLIT = 297
HEADER_Y = 735


@dataclass
class Span:
    text: str
    font: str
    size: float

    @property
    def bold(self) -> bool:
        return "Bold" in self.font or "SemiBold" in self.font

    @property
    def italic(self) -> bool:
        return "Italic" in self.font


@dataclass
class Line:
    page: int
    column: int
    x: float
    y: float
    spans: list[Span] = field(default_factory=list)

    @property
    def text(self) -> str:
        return clean("".join(span.text for span in self.spans))

    @property
    def size(self) -> float:
        sizes = [span.size for span in self.spans if span.text.strip()]
        return max(sizes) if sizes else 0

    @property
    def font(self) -> str:
        spans = [span for span in self.spans if span.text.strip()]
        return spans[0].font if spans else ""

    def starts_bold(self) -> str | None:
        """Libellé en gras au début de la ligne (« Pv », « Temps d'incantation : »…), sinon None."""
        label = []
        for span in self.spans:
            if not span.text.strip() and label:
                label.append(span.text)
                continue
            if span.bold:
                label.append(span.text)
            else:
                break
        text = clean("".join(label))
        return text or None


def clean(text: str) -> str:
    text = text.translate(SPACES).replace("\u2019", "'").replace("\u2011", "-")
    return re.sub(r" {2,}", " ", text).strip()


def read_lines(pdf: Path, first: int = 1, last: int | None = None) -> list[Line]:
    """Lignes des pages first à last (numérotées à partir de 1), colonne de gauche puis de droite."""
    doc = pymupdf.open(pdf)
    last = last or doc.page_count
    result: list[Line] = []
    for number in range(first, last + 1):
        page = doc[number - 1]
        lines: list[Line] = []
        for block in page.get_text("dict")["blocks"]:
            for raw in block.get("lines", []):
                x0, y0, x1, _ = raw["bbox"]
                if y0 > HEADER_Y:
                    continue  # pied de page : titre du document et numéro de page
                spans = [Span(s["text"], s["font"], s["size"]) for s in raw["spans"]]
                # Ligne de base (et non le haut du cadre, qui varie avec la police) pour l'ordre de lecture
                y0 = max(s["origin"][1] for s in raw["spans"])
                if not "".join(s.text for s in spans).strip():
                    continue
                # Une ligne qui déborde largement sur les deux colonnes (titre de chapitre, tableau) reste à gauche
                column = 1 if x0 >= COLUMN_SPLIT - 10 else 0
                lines.append(Line(number, column, x0, y0, spans))
        lines.sort(key=lambda line: (line.column, round(line.y), line.x))
        result.extend(merge_same_row(lines))
    return result


def merge_same_row(lines: list[Line]) -> list[Line]:
    """Fusionne les fragments d'une même ligne visuelle (cellules de tableau, libellés posés à part), de gauche à droite."""
    rows: list[list[Line]] = []
    for line in lines:
        row = rows[-1] if rows else None
        if row and row[0].column == line.column and abs(row[0].y - line.y) < 3:
            row.append(line)
        else:
            rows.append([line])
    merged: list[Line] = []
    for row in rows:
        row.sort(key=lambda line: line.x)
        first = Line(row[0].page, row[0].column, row[0].x, min(line.y for line in row), list(row[0].spans))
        for line in row[1:]:
            first.spans.append(Span(" ", "", 0))
            first.spans.extend(line.spans)
        merged.append(first)
    return merged


def join_text(lines: list[Line]) -> str:
    """Texte d'un paragraphe : recolle les mots coupés en fin de ligne (« plu- » + « sieurs »)."""
    text = ""
    for line in lines:
        part = line.text
        if text.endswith("-") and part[:1].islower() and not text.endswith(" -"):
            text = text[:-1] + part
        elif text:
            text += " " + part
        else:
            text = part
    return text
