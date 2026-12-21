"""Construit un paquet .pam par mod (mod.toml + dist/index.js, et index.css s'il existe).

Un .pam s'installe sur un serveur de production depuis les paramètres de la campagne (mods),
puisque les dossiers de mods de développement y sont désactivés.

Usage (après `npm run build` dans mods/) : python scripts/paquets_mods.py [dossier de sortie]
"""

import sys
import tomllib
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

RACINE = Path(__file__).resolve().parent.parent


def main() -> None:
    sortie = Path(sys.argv[1]) if len(sys.argv) > 1 else RACINE / ".cache" / "pam"
    sortie.mkdir(parents=True, exist_ok=True)
    for manifeste in sorted((RACINE / "mods").glob("*/mod.toml")):
        dossier = manifeste.parent
        script = dossier / "dist" / "index.js"
        if not script.exists():
            sys.exit(f"{dossier.name} : dist/index.js absent, lancer d'abord npm run build dans mods/")
        mod = tomllib.loads(manifeste.read_text(encoding="utf-8"))["mod"]
        paquet = sortie / f"{mod['tag']}-{mod['version']}.pam"
        with ZipFile(paquet, "w", ZIP_DEFLATED) as archive:
            archive.write(manifeste, "mod.toml")
            archive.write(script, "index.js")
            css = dossier / "dist" / "index.css"
            if css.exists():
                archive.write(css, "index.css")
        print(f"{paquet} ({paquet.stat().st_size // 1024} Kio)")


if __name__ == "__main__":
    main()
