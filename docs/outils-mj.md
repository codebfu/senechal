# Outils du MJ — liste de contrôle (lot 5)

Les outils du lot 5 sont dans le mod `senechal.sheet` (version 0.3.0). Ils s'ouvrent depuis le menu de gauche
(roue dentée) ; les boutons réservés au MJ n'apparaissent pas chez les joueurs. Les données vivent dans des DataBlocks
de la campagne : les données secrètes (écran, rencontres, tables, journal secret) sont dans des DataBlocks que seul le
MJ peut lire, elles n'arrivent jamais chez un joueur.

Chaque point est vérifié par le test de bout en bout `e2e/tests/outils-mj.spec.ts` (✔) ou à la main avant une séance (◻).

## Préparer la campagne

| Point | Comment | Vérifié |
|---|---|---|
| Créer du contenu maison (sort, objet, créature, don, espèce, historique, sous-classe) | Menu → « Contenu maison » → type → « Créer » ; effets sur le personnage (CA, caractéristiques, jets, défenses…) | ✔ don à +1 CA |
| Dupliquer une créature du SRD pour la modifier | « Contenu maison » → type « Créature » → « Dupliquer une créature du SRD… » | ◻ |
| Échanger du contenu entre campagnes | « Contenu maison » → « Exporter (JSON) » / « Importer… » | ◻ |
| Donner un don, une espèce, un historique ou une sous-classe maison à un personnage | Fiche → « Construction » → « Contenu maison » → « Donner au personnage » ; les effets s'appliquent aussitôt, aussi sur le téléphone | ✔ |
| Former le groupe | Clic droit sur le token d'un personnage → « Ajouter au groupe » | ✔ |
| Préparer une rencontre | Menu → « Rencontres » : niveaux du groupe (ou saisis), budget PX 2024, difficulté, rencontres enregistrées | ✔ |
| Écrire des tables aléatoires | Menu → « Tables aléatoires » → « Nouvelle table » : une entrée par ligne ou « 1-3 Texte » ; les dés sont déduits | ✔ |
| Préparer le journal | Menu → « Journal » : quêtes (en cours, terminée, échouée), lieux, PNJ, factions, séances ; liens `[[Titre]]` ; entrées secrètes cochées « secret » | ✔ |
| Préparer l'ambiance | Menu → « Ambiance » : nom et adresse d'un fichier audio (ressource téléversée `/static/assets/…` ou adresse web) | ✔ |

## Pendant la séance

| Point | Comment | Vérifié |
|---|---|---|
| Écran du MJ | Menu → « Écran du MJ » : notes privées, aide-mémoire (DD, abri, actions, états du SRD), résumé du groupe | ◻ |
| Lancer une table aléatoire | « Tables aléatoires » → choisir → « Lancer » (jet visible du MJ seul), puis « Envoyer dans le chat » si besoin | ✔ |
| Distribuer un document | Menu → « Documents » : titre, texte, image facultative ; « Tout le monde » ou un seul personnage du groupe | ✔ public et privé (un autre joueur ne voit pas le document privé) |
| Mettre à jour le journal et la date | « Journal » : date dans le monde, prochaine séance ; les joueurs lisent les entrées publiques | ✔ entrée secrète invisible du joueur |
| Lancer une ambiance | « Ambiance » → « Jouer » (en boucle ou non), « Arrêter » ; chaque joueur règle son volume | ✔ |
| Forme sauvage / Métamorphose | Fiche → « Fiche » → « Forme animale » : bêtes permises selon le niveau de druide (FP, vol), ou toutes pour Métamorphose ; PV temporaires, Force, Dextérité, Constitution, CA, vitesse et attaques de la bête | ✔ |
| Compagnon ou familier d'un joueur | Clic droit sur son token (MJ) → « Compagnon du joueur… » ; le joueur propriétaire du token fait clic droit → « Fiche de compagnon » (PV, états, jets, actions) | ◻ |

## Après la séance

| Point | Comment | Vérifié |
|---|---|---|
| Donner des PX | « Groupe » → cocher → PX (répartis ou non) → « Donner les PX » | ✔ |
| Donner des pièces ou des objets | « Groupe » → pièces, ou objet du SRD, maison ou en texte libre | ◻ |
| Sauvegarder la campagne | « Écran du MJ » → « Sauvegarde » → export JSON (contenu maison, groupe, journal, tables, rencontres, documents, ambiance et fiches du groupe) ; l'import restaure ces données | ◻ |
