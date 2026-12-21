# @senechal/aidedd

Lecture, conversion, mise à jour et export des fichiers XML du créateur de personnage 2024 d'AideDD
(élément `<creator>`, format `0.8`). Aucun texte d'AideDD n'est repris : seuls les noms et les identifiants
servent à relier les éléments au SRD 5.2.1.

- `importAidedd(xml)` → construction Sénéchal + rapport (un élément par ligne : `srd`, `custom` « à compléter »,
  `disabled` importé désactivé, `kept` conservé tel quel pour l'export, `unresolved`).
- `exportAidedd(personnage)` repart du dernier XML importé et ne réécrit que les champs dont la construction a
  changé : un aller-retour sans modification rend le fichier à l'identique.

Identifiants déduits des fichiers : classes dans l'ordre alphabétique anglais à partir de 1, compétences à partir
de 0. Les identifiants de langues et d'alignement ne sont pas encore confirmés : ils sont conservés tels quels.
`spellsN` est lu comme « sorts de niveau N mod 10 de la classe 1 (N < 10) ou 2 (N ≥ 10) ».

Les jeux de test de `test/fixtures` sont fictifs. Les vrais fichiers de joueurs vont dans `tests-prives/`
(ignoré par git) ; le test correspondant est sauté en leur absence.
