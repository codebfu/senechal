# Règles du projet Sénéchal

Ces règles s'appliquent à ce dépôt et **remplacent les règles globales** quand elles divergent.

## Langue

- Tout en français : documentation, README, commentaires du code, messages de commit, réponses.
- Les identifiants du code (variables, fonctions, fichiers) restent en anglais.
- Le code d'origine de PlanarAlly garde ses commentaires anglais : ne pas les traduire (conflits de fusion).

## Références

- Plan, décisions et avancement : `docs/PLAN.md`. Le mettre à jour quand une décision change ou qu'un lot avance.
- Écarts avec PlanarAlly : `docs/core-changes.md`. **Toute modification d'un fichier d'origine de PlanarAlly y est consignée**, avec sa raison et la conduite à tenir en cas de conflit.

## Principes

- Règles D&D 5e **2024** (SRD 5.2.1, version française officielle). Aucun contenu hors SRD dans le dépôt ; pas d'aspiration d'AideDD, D&D Beyond ou 5e.tools.
- La couche 5e vit dans des mods (`mods/`, identifiants `senechal.*`) ; ne modifier le cœur de PlanarAlly que lorsqu'un mod ne peut pas faire autrement, par des changements petits et isolés.
- Ne pas reformater ni « moderniser » le code de PlanarAlly en dehors des changements nécessaires.
- Aucun fichier réel de joueur dans le dépôt : les vrais fichiers vont dans `tests-prives/` (ignoré par git) ; les jeux de test versionnés sont fictifs.
- Dernières versions stables des dépendances ; toute exception est justifiée dans `docs/core-changes.md`.

## Environnement

- Toujours charger l'environnement avant les commandes npm, uv ou Playwright : `source scripts/env.sh`. Il garde les caches dans `.cache/` (sur `D:`) et fait exécuter les scripts npm par bash sous Windows.
- Préparer ou remettre à plat le poste : `bash scripts/prepare-dev.sh`.
- Fins de ligne LF partout. Attention sous Windows : `Path.write_text` de Python écrit des CRLF ; écrire en binaire ou avec `newline="\n"`.
- Ne rien laisser traîner sur `C:` ; les fichiers temporaires vont dans `.cache/`.

## Vérifications avant de livrer

Lancer les vérifications concernées (voir le tableau « Tests » du README) et rapporter fidèlement leur résultat. Après une modification du serveur : test de fumée HTTP ; après une modification des mods ou du client : tests de bout en bout.

## Git

- Petits commits en français, au fil de l'eau.
- Publication sur `codebfu/senechal` à la fin de chaque lot, après présentation du résultat et accord de l'utilisateur.
