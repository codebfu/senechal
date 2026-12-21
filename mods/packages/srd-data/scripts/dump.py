"""Outil de mise au point : affiche les lignes d'une plage de pages avec leur style."""

import sys
from pathlib import Path

from pdf_lines import read_lines

pdf, first, last = Path(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
for line in read_lines(pdf, first, last):
    label = line.starts_bold()
    print(f"{line.page:3} c{line.column} {line.x:4.0f} {line.size:4.1f} {line.font[:22]:22} {'B ' if label else '  '}| {line.text}")
