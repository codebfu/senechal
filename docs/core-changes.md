# Écarts avec PlanarAlly

Ce document liste tout ce qui, dans Sénéchal, diffère du dépôt d'origine [PlanarAlly](https://github.com/Kruptein/PlanarAlly).
Il sert à garder les fusions avec PlanarAlly prévisibles : chaque modification d'un fichier d'origine doit y figurer, avec sa raison.

## Base

| Élément | Valeur |
|---|---|
| Dépôt d'origine | `Kruptein/PlanarAlly`, déclaré comme dépôt distant `upstream` |
| Branche suivie | `dev` (l'API de mods 0.8 n'est pas encore dans une version publiée) |
| Commit de départ | `8b929895` — 10/12/2026 — « feat(Settings): Add mod APi version to DM settings » |

## Fichiers ajoutés (aucun conflit possible)

| Chemin | Rôle |
|---|---|
| `docs/PLAN.md`, `docs/core-changes.md` | Plan du projet et ce document |
| `mods/` | Espace de travail npm des mods Sénéchal (`senechal.*`) |
| `e2e/` | Tests de bout en bout Playwright |
| `scripts/` | Environnement de dev (`env.sh`), préparation (`prepare-dev.sh`), configuration de dev du serveur, test de fumée HTTP |
| `deploy/` | Déploiement de production : Docker Compose, configuration du serveur, hôte virtuel Apache, script d'installation |
| `.github/workflows/ci.yml` | Intégration continue Sénéchal |
| `.github/dependabot.yml` | Mises à jour automatiques des dépendances |
| `CLAUDE.md` | Règles de travail du projet |

## Fichiers d'origine modifiés

| Fichier | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `README.md` | Remplacé par le README de Sénéchal | Garder notre version |
| `LICENSE` | Ligne de copyright Sénéchal ajoutée sous celle de PlanarAlly (texte MIT inchangé) | Garder les deux lignes |
| `.gitignore` | Lignes ajoutées en fin de fichier (caches, mods, e2e, `tests-prives/`) | Garder les deux blocs |
| `Dockerfile` | Images de base : `node:26-alpine` et `python:3.15-slim-trixie` + binaire uv copié depuis `ghcr.io/astral-sh/uv` | Garder nos images, reprendre le reste de PlanarAlly |
| `client/package.json`, `client/package-lock.json` | Versions des dépendances (section suivante) | Reprendre les versions les plus récentes des deux côtés, puis régénérer le verrou avec `npm install` |
| `mod-api/package.json`, `mod-api/package-lock.json` | `@types/node` 26, Vite 8.4.5 | Idem |
| `server/pyproject.toml`, `server/uv.lock` | python-socketio 5.20.0, python-engineio 4.15.3, ruff 0.17.8 ; dépendances indirectes mises à jour | Reprendre les versions les plus récentes, puis `uv lock --upgrade` |

Aucune modification du code source de PlanarAlly pour l'instant. Les modifications du cœur prévues (C1 à C8, voir `docs/PLAN.md` section 3.4) seront listées ici au fur et à mesure.

## Plusieurs administrateurs

`admin_user` (section `[general]` de `config.toml`) accepte un nom ou une liste de noms. Tous ont les mêmes droits ; ils peuvent créer des comptes même quand `allow_signups = false`.

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `server/src/config/types.py` | `admin_user` accepte une liste ; méthode `GeneralConfig.is_admin` | Garder notre version |
| `server/src/api/socket/admin/__init__.py`, `server/src/api/socket/dashboard/__init__.py` | Contrôle par `is_admin` au lieu d'une comparaison directe | Garder l'appel à `is_admin` |

## Workflows GitHub hérités

Les workflows de PlanarAlly (`pull_request.yaml`, `docker.yml`, `codeql-analysis.yml`) sont **conservés dans le dépôt mais désactivés sur GitHub** (`gh workflow disable`). Ils publient l'image Docker de PlanarAlly ou font doublon avec `ci.yml`. Ne pas les supprimer : cela créerait des conflits à chaque fusion.
Dependabot les exclut aussi (`exclude-paths` dans `.github/dependabot.yml`), pour ne pas proposer de modifications de fichiers d'origine.

`astral-sh/setup-uv` ne publie plus d'étiquette majeure mobile (`v10`) : `ci.yml` cite donc une version complète (`v10.4.2`), que Dependabot met à jour.

## Versions retenues et exceptions

Mise à jour du 21/12/2026. Tout est à la dernière version stable, sauf :

| Paquet | Retenu | Dernière | Raison | Condition pour lever l'exception |
|---|---|---|---|---|
| `typescript` | 6.0.3 | 7.1.2 | vue-tsc 3.4.4 (le plus récent) échoue avec TypeScript 7 : `ERR_PACKAGE_PATH_NOT_EXPORTED ./lib/tsc` (TypeScript 7 n'a plus d'API JavaScript) | Une version de vue-tsc compatible avec TypeScript 7 |
| `sass-embedded` | 1.109.0 | 2.2.0 | Vite 8.4.5 déclare la dépendance pair `sass-embedded ^1.70.0` ; npm refuse l'arbre avec Sass 2 | Une version de Vite qui accepte Sass 2 |
| `peewee` | 3.19.0 | 4.5.3 | peewee 4 supprime `playhouse.sqlite_ext.SqliteExtDatabase`, utilisé dans 5 fichiers du cœur (`db/`, `save.py`, `export/`) | Migration faite par PlanarAlly (à reprendre lors d'une fusion) |
| `vue-toastification` | 2.0.0-rc.5 | « 1.7.14 » | Fausse alerte : 1.7.14 est la branche Vue 2 ; rc.5 est la version la plus récente pour Vue 3 | — |

Ces versions majeures sont ignorées par Dependabot (`.github/dependabot.yml`).

### Python 3.15 sans modifier `requires-python`

Le serveur tourne en Python 3.15 (poste de dev, CI, Docker), mais `requires-python` reste `>=3.13.2` comme dans PlanarAlly.
Passer à `>=3.15` ferait cibler Python 3.15 par Ruff, qui réclamerait alors 45 corrections (règle `UP037`) et un reformatage dans le code de PlanarAlly, donc des conflits à chaque fusion.
Python 3.15 est imposé explicitement : `uv sync --python 3.15` (`scripts/prepare-dev.sh`), `python-version` dans la CI, image `python:3.15-slim-trixie`.

### Scripts d'installation npm bloqués

npm 11 bloque par défaut les scripts d'installation de `@parcel/watcher`, `bufferutil` et `esbuild`. Ils l'étaient déjà dans l'état de départ et tout fonctionne avec leurs binaires précompilés : ils restent bloqués.

## Fusionner les évolutions de PlanarAlly

```bash
git fetch upstream
git merge upstream/dev
```

Puis résoudre les conflits selon les tableaux ci-dessus, relancer `bash scripts/prepare-dev.sh`, les vérifications de la CI et les tests de bout en bout, et mettre à jour le commit de départ en tête de ce document.
