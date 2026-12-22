# Sénéchal

Table de jeu virtuelle web, auto-hébergée, pour la **5e édition du plus célèbre des jeux de rôle (règles 2024, SRD 5.2.1)**.

Le MJ et chaque joueur pilotent ce qui leur appartient : fiches, tokens, jets de dés, ressources. Le MJ garde la main sur les monstres, les cartes, le brouillard de guerre et le combat, et peut prendre le contrôle d'un personnage. Les dés sont tirés par le serveur.

> **Projet non officiel, non affilié à Wizards of the Coast.**
> Compatible avec la cinquième édition ; seul le contenu du SRD 5.2.1 (CC-BY-4.0) est fourni.

## État

En construction. Le plan complet, les décisions et l'avancement sont dans [`docs/PLAN.md`](docs/PLAN.md).

Pour jouer : [guide du joueur](docs/guide-joueur.md), [guide du MJ](docs/guide-mj.md) et [liste de contrôle des outils du MJ](docs/outils-mj.md).
Installation et exploitation du serveur : [`deploy/README.md`](deploy/README.md).

## Base technique

Sénéchal est un fork de [PlanarAlly](https://github.com/Kruptein/PlanarAlly) (licence MIT), dont il conserve toutes les fonctions : cartes infinies, calques, étages, lumière dynamique, vision par token, brouillard de guerre, initiative, dés 3D, notes, chat.
La couche D&D 5e (fiches, règles, combat, compendium, outils du MJ, import AideDD) est écrite sous forme de mods PlanarAlly, dans `mods/`.
Les écarts avec PlanarAlly sont listés dans [`docs/core-changes.md`](docs/core-changes.md).

| Dossier | Contenu |
|---|---|
| `client/` | Client PlanarAlly (Vue 3, TypeScript) |
| `server/` | Serveur PlanarAlly (Python, aiohttp, Socket.IO) |
| `mod-api/` | Types de l'API de mods PlanarAlly |
| `mods/` | Mods Sénéchal |
| `e2e/` | Tests de bout en bout (Playwright) |
| `scripts/` | Environnement de développement et outils |
| `docs/` | Plan et documentation |

## Développement

Prérequis : Node.js 26, Python 3.15, [uv](https://docs.astral.sh/uv/), et bash (Git Bash sous Windows).

Préparer le poste (dépendances, builds, configuration de dev du serveur) :

```bash
bash scripts/prepare-dev.sh
```

Dans chaque nouveau terminal, charger l'environnement (caches dans `.cache/`, shell des scripts npm sous Windows) :

```bash
source scripts/env.sh
```

Lancer le serveur, puis ouvrir http://localhost:8000 :

```bash
cd server && uv run planarally.py
```

Pour travailler sur le client avec rechargement à chaud : `cd server && uv run planarally.py dev` dans un terminal, `cd client && npm run dev` dans un autre.

## Tests

| Commande | Vérifie |
|---|---|
| `cd client && npx vitest run` | Tests unitaires du client |
| `cd client && npm run vue-tsc && npm run lint:ci && npm run format:ci` | Types, lint, formatage du client |
| `cd server && uv run ruff format --check src && uv run ruff check src` | Formatage et lint du serveur |
| `cd server && uv run pytest` | Tests du serveur (dés, visibilité des jets) |
| `cd mods && npm run typecheck && npm run build` | Types et build des mods |
| `python scripts/smoke_http.py` | Test de fumée HTTP (serveur lancé) |
| `cd e2e && npx playwright test` | Tests de bout en bout (serveur sur un autre port : `SENECHAL_URL=http://127.0.0.1:8123 npx playwright test`) |

La CI GitHub Actions (`.github/workflows/ci.yml`) lance tout cela à chaque push et pull request, ainsi que le build de l'image Docker.

## Licences

- Code : licence MIT (voir [`LICENSE`](LICENSE)), y compris le code d'origine de PlanarAlly © Darragh Van Tichelen.
- Contenu de règles : *This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.*
