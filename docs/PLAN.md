# Sénéchal — Plan du projet

> **Statut :** plan validé le 21/12/2026 — lot 0 réalisé, publié sur GitHub et déployé sur https://senechal.codebfu.fr (voir section 11) ; passage aux règles 2024 (SRD 5.2.1) le 21/12/2026
>
> **Nom :** Sénéchal, l'intendant qui fait tourner le château, comme l'outil au service du MJ. Dépôt : `codebfu/senechal`.
>
> Légende utilisée dans le catalogue des fonctionnalités :
> - **PA** — fonction héritée de PlanarAlly, conservée telle quelle (éventuellement restylée ou traduite)
> - **MOD** — développée par nous sous forme de mods PlanarAlly (la couche D&D 5e)
> - **CŒUR** — modification faite directement dans notre fork du cœur de PlanarAlly

---

## 1. Résumé

Sénéchal est une table de jeu virtuelle (VTT) web auto-hébergée pour **Donjons & Dragons 5e édition, règles 2024** (SRD 5.2.1).
C'est un fork de [PlanarAlly](https://github.com/Kruptein/PlanarAlly) (cartes de combat, lumière, vision, brouillard de guerre, initiative, dés 3D…), complété par une couche 5e complète écrite sous forme de mods PlanarAlly : fiches de personnage, automatisation des règles, combat, compendium, outils du MJ et import de personnages AideDD.

Le MJ et chaque joueur pilotent ce qui leur appartient ; le MJ peut en plus prendre le contrôle du personnage d'un joueur. Les dés sont tirés par le serveur. Tout ce qui figure dans ce document est livré dans la première version (v1).

## 2. Décisions

| Sujet | Décision |
|---|---|
| Règles | D&D 5e **2024**, référence **SRD 5.2.1** (traduction française officielle publiée par Wizards of the Coast le 08/12/2025). Tout ce qui est hors SRD est saisi en contenu maison. Les règles 2014 ne sont pas prises en charge (choix initial remplacé le 21/12/2026) |
| Périmètre | Toutes les fonctionnalités dans la v1, construites par lots de travail (section 11) |
| Utilisateurs | Un seul groupe : 1 MJ + 4 joueurs, une seule campagne |
| Mode de jeu | À distance ; voix sur Discord, en dehors de l'application ; dés lançables depuis un téléphone |
| Base | Fork de PlanarAlly (MIT) ; **toutes les fonctions de PlanarAlly sont conservées** |
| Couche 5e | Nos propres mods PlanarAlly, écrits de zéro. Les mods 5e d'exemple publiés par l'auteur de PlanarAlly n'ont pas de licence de code : ils servent d'inspiration uniquement, aucun code n'est copié |
| Contribution amont | Aucune contribution à PlanarAlly pour l'instant ; les évolutions de PlanarAlly sont fusionnées régulièrement dans le fork |
| Langue | Français uniquement (interface et contenu). Tous les textes passent par l'i18n pour pouvoir ajouter des traductions plus tard |
| Hébergement | Serveur public du propriétaire ; comptes identifiant / mot de passe |
| Nom | Sénéchal (projet non officiel, non affilié à Wizards of the Coast) |
| Dépôt | Dépôt GitHub public `codebfu/senechal`, licence MIT ; petits commits, publication à la fin de chaque lot après présentation du résultat |
| Documentation | Tout en français : documents, README, commentaires du code, messages de commit. Les identifiants du code restent en anglais ; le code d'origine de PlanarAlly garde ses commentaires anglais |
| Données des joueurs | Aucun fichier réel de joueur dans le dépôt : les tests utilisent des fichiers fictifs |
| Dépendances | Dernières versions stables, maintenues à jour avec Dependabot (section 8) |
| Outillage | npm (workspaces) pour les mods, uv pour le serveur ; caches et navigateurs de test sur `D:` dans le dépôt (`.cache/`, ignoré) |
| Légal | Strictement dans le cadre des licences : SRD 5.2.1 (CC-BY-4.0), code MIT, aucun contenu tiers copié |

## 3. Base : PlanarAlly

### 3.1 Pourquoi PlanarAlly

- VTT open source actif (MIT), auto-hébergeable, web, avec les fonctions de VTT les plus difficiles déjà faites : lumière dynamique, vision par token, brouillard de guerre, étages.
- **Système de mods** officiel (`@planarally/mod-api`) : compendium, blocs de données par token et par salle avec droits d'accès (`dm`, `room`, `owner`), API de dés, onglets et menus contextuels, API entre mods. Toute la couche 5e peut vivre dans des mods, ce qui limite nos modifications du cœur et garde les fusions avec PlanarAlly gérables.
- Technologies : client Vue 3 + TypeScript, serveur Python (aiohttp + Socket.IO), ORM peewee.

### 3.2 Fonctions héritées de PlanarAlly (conservées)

- **Cartes :** canevas infini, plusieurs lieux (cartes) par campagne, calques (carte, tokens, MJ seul…), étages, grilles carrées et hexagonales.
- **Lumière et vision :** lumière dynamique, lumière ambiante, outil lumière, vision par token, brouillard de guerre, outil vision.
- **Logique de carte :** portes et zones de téléportation.
- **Tokens :** auras, compteurs (barres de PV par exemple), variantes, groupes, modèles, données personnalisées, liste des personnages.
- **Outils :** sélection, dessin, règle, ping, calibrage de carte, notes, outil de zone « sort », outil de dés.
- **Dés :** expressions avec calculs et variables liées aux données du token, macros, historique, dés 3D (Babylon.js + Havok).
- **Suivi d'initiative**, **notes** (avec droits d'accès et notes liées aux tokens), **chat**, **annuler / rétablir**.
- **Ressources :** gestionnaire d'images, partage, stockage distant S3 en option, import Dungeondraft.
- **Plateforme :** comptes utilisateurs, panneau d'administration, i18n (traduction française existante), image Docker, serveur utilisable hors ligne.

### 3.3 Suivi de PlanarAlly

- Le fork part de la branche **`dev` de PlanarAlly, à un commit figé** (`8b929895`, 10/12/2026) : la version 0.8 de l'API de mods, sur laquelle repose notre modèle de mods, n'est pas encore dans une version publiée (dernière version : v2026.2, 13/09/2026). On passera sur les versions publiées dès que l'une d'elles l'inclura.
- Dépôt distant `upstream` = `Kruptein/PlanarAlly` ; fusion régulière de ses évolutions.
- Chaque modification du cœur est listée et justifiée dans `docs/core-changes.md` pour garder les fusions prévisibles.

### 3.4 Modifications du cœur (CŒUR)

| Id | Modification | Raison |
|---|---|---|
| C1 | Dés tirés par le serveur | Aujourd'hui les jets sont calculés dans le navigateur et le serveur ne fait que relayer le résultat : un joueur pourrait le falsifier |
| C2 | Résultat imposé aux dés 3D | L'animation 3D doit tomber sur le résultat choisi par le serveur (aujourd'hui le résultat découle de la physique) |
| C3 | Prise de contrôle d'un joueur par le MJ (« jouer en tant que » / « voir comme »), avec demande d'accord | Exigence (section 4.2) |
| C4 | Visibilité des noms de tokens | Noms masqués aux autres joueurs par défaut ; le MJ peut imposer ou cacher un nom (section 4.3) |
| C5 | Visibilité d'un jet pour un joueur précis | PlanarAlly partage les jets avec `all`, `dm` ou `none` ; il faut aussi « un joueur précis » |
| C6 | Page téléphone | Affichage mobile pour les dés et les actions rapides (section 5.9) |
| C7 | Extensions de l'API de mods | Seulement là où les mods ne peuvent pas agir (cartes de chat avec boutons, points d'accroche de l'initiative…), au strict minimum |
| C8 | Durcissement pour un hébergement public | Inscriptions fermées, limitation des tentatives de connexion (section 9) |

## 4. Rôles et permissions

### 4.1 Rôles

| Capacité | MJ | Joueur |
|---|---|---|
| Fiches, tokens, ressources, jets et notes de personnage | Tous les personnages | Les siens uniquement |
| Monstres, PNJ, cartes, brouillard, lumières, initiative | Oui | Non |
| Voir les statistiques et les PV exacts des monstres | Oui | Non (PV affichés sous forme d'état : indemne / blessé / en sang / mourant) |
| Jets cachés | Oui | Oui (visibles par le MJ) |
| Contenu maison | Oui | Propose, le MJ valide |
| Récompenses (XP, objets, argent) | Attribue | Reçoit |
| Lire les notes privées des joueurs | **Oui** | Les siennes uniquement |
| Prendre le contrôle du personnage d'un joueur | **Oui** (avec demande d'accord) | — |

Options de campagne : validation par le MJ des changements sensibles (XP, objets, montée de niveau), autorisation ou non de déplacer ses tokens hors de son tour.

### 4.2 Prise de contrôle d'un joueur par le MJ (C3)

- **Jouer en tant que** : le MJ utilise la fiche, les tokens, les ressources et les dés du joueur. Les jets sont affichés « MJ pour <personnage> ».
- **Voir comme** : le MJ voit exactement ce que voit le joueur (vision, brouillard de guerre, éléments révélés, accès aux notes).
- **Accord** : le MJ demande le contrôle ; le joueur reçoit une demande (sur ordinateur et sur téléphone) avec *Accepter* / *Refuser*. **Sans réponse, le contrôle est accordé automatiquement au bout de 30 secondes.**
- Un indicateur visible signale à tous que le MJ contrôle un personnage.
- Chaque action faite au nom d'un joueur est enregistrée dans un journal que le joueur peut consulter.
- Si le joueur est hors ligne, la règle est la même : contrôle accordé au bout de 30 secondes.
- Le joueur peut reprendre la main à tout moment, ce qui met fin à la prise de contrôle.

### 4.3 Noms des tokens (C4)

- Les joueurs nomment librement leurs tokens (personnage, familier, invocation, monture). Le nom du token peut différer du nom de la fiche.
- **Par défaut, le nom d'un token n'est visible que par son propriétaire et le MJ.** Les autres joueurs ne voient **aucun nom** (ni libellé générique). Le propriétaire ou le MJ peut le révéler à tous.
- Le MJ peut **imposer** un nom (verrouillé pour le joueur) ou le **cacher** (incognito, déguisement).

## 5. Catalogue des fonctionnalités (toutes dans la v1)

### 5.1 Campagne et séances

- **PA** Comptes, campagne, invitations, présence des joueurs connectés, reconnexion.
- **MOD** Planification des séances (date) et compte rendu de séance dans le journal.
- **MOD** Export / sauvegarde de la campagne en JSON (personnages, contenu maison, journal), en plus des sauvegardes du serveur.

### 5.2 Fiche de personnage (règles 2024)

- **MOD** Caractéristiques et modificateurs, bonus de maîtrise, jets de sauvegarde, compétences avec maîtrise / expertise / Touche-à-tout, Perception / Investigation / Perspicacité passives.
- **MOD** CA calculée selon l'armure (légère / intermédiaire avec plafond de Dex / lourde), le bouclier, la Défense sans armure (barbare, moine) et les effets.
- **MOD** PV, PV temporaires, dés de vie, vitesse, Inspiration héroïque, langues, maîtrises, capacités et traits.
- **MOD** Toutes les valeurs dérivées sont calculées automatiquement **et** peuvent être corrigées à la main.
- **MOD** Ressources avec récupération au repos court / long (rage, conduit divin, points de sorcellerie, imposition des mains…).
- **MOD** Magie : sorts connus / préparés, rituels, concentration, sorts lancés à un niveau supérieur, DD de sauvegarde et bonus d'attaque des sorts, emplacements de sorts y compris la **table du multiclassage** et la **magie de pacte**.
- **MOD** Repos court (dépense des dés de vie) et repos long (récupération de tous les PV et de tous les dés de vie, un niveau d'épuisement en moins, règle 2024).
- **MOD** Inventaire : objets, quantités, poids, monnaie (pc / pa / pe / po / pp), munitions, harmonisation (3 objets au maximum), encombrement en variante optionnelle.
- **MOD** Jets contre la mort (20 naturel → 1 PV, 1 naturel → deux échecs), états, épuisement (règle 2024 : −2 par niveau aux tests de d20 et −1,5 m de vitesse par niveau, mort au niveau 6).
- **MOD** Création guidée : classe, historique (bonus de caractéristiques +2 / +1 ou +1 / +1 / +1 et don d'origine), espèce et lignage, caractéristiques (achat de 27 points, tableau standard 15/14/13/12/10/8, 4d6 en gardant les 3 meilleurs), équipement de départ ou or.
- **MOD** Montée de niveau guidée : PV (moyenne ou jet), amélioration de caractéristique ou don, sous-classe au niveau 3, don épique au niveau 19, nouvelles capacités et nouveaux sorts, multiclassage avec prérequis.
- **MOD** Attaques générées depuis les armes (propriétés finesse, polyvalente, à distance, lancer… et **maîtrises d'armes** 2024) et depuis les sorts.
- **MOD** **Moteur d'effets et de modificateurs** : objets magiques, sorts, dons et états modifient les valeurs (+1 CA, avantage sur X, résistance à Y…). C'est le cœur du moteur de règles.
- **MOD** Fiches alternatives : familiers, montures, compagnons, Forme sauvage et métamorphose.
- **MOD** Suivi de l'XP et du niveau.

### 5.3 Dés

- **CŒUR** Jets tirés par le serveur (C1), avec animation 3D sur le résultat du serveur (C2) ; la 3D est désactivable par utilisateur.
- **PA/MOD** Notation complète : calculs et variables (PA), plus garder / écarter (`4d6kh3`), avantage / désavantage, relances.
- **MOD** Jets en un clic depuis la fiche : tests, sauvegardes, attaques, dégâts, sorts, initiative.
- **MOD** Bonus de situation (Bénédiction +1d4, Inspiration bardique, Assistance…).
- **MOD** Les coups critiques doublent les dés de dégâts ; 20 et 1 naturels mis en évidence.
- **PA/CŒUR** Visibilité : public, MJ seul (jet caché), soi-même, un joueur précis (C5).
- **PA** Historique des jets, macros.
- **MOD** **Jets demandés par le MJ** : par exemple « Sauvegarde de DEX DD 15 pour A, B et C » ou « tout le monde : Perception ». Les joueurs reçoivent une notification (ordinateur et téléphone) et lancent en un clic ; le MJ voit un récapitulatif réussites / échecs.
- **MOD** Statistiques de dés par joueur.

### 5.4 Combat

- **PA/MOD** Suivi d'initiative avec automatisation 5e : jet automatique avec le modificateur d'initiative, désavantage en cas de surprise (2024), option de regrouper les monstres identiques, égalités départagées selon la règle 2024 (le MJ tranche), retarder son tour, compteur de rounds.
- **MOD** Dégâts et soins rapides, PV temporaires.
- **MOD** États avec icônes sur les tokens et rappel de leurs effets.
- **MOD** Dégâts appliqués en tenant compte des résistances, vulnérabilités et immunités.
- **MOD** Jet de concentration proposé automatiquement (DD = moitié des dégâts, minimum 10, maximum 30, règle 2024).
- **MOD** Durées d'effets en rounds, qui expirent automatiquement ; rappels de début et de fin de tour.
- **MOD** Suivi par tour de l'action, de l'action bonus, de la réaction et du déplacement.
- **MOD** Actions légendaires (usages supplémentaires dans le repaire), résistances légendaires.
- **MOD** Ciblage : sélection des cibles, attaque comparée à la CA (côté MJ), dégâts appliqués en un clic depuis une carte de chat.
- **MOD** Sorts de zone : tokens touchés mis en évidence, jets de sauvegarde de groupe demandés en un clic.
- **PA/MOD** Les monstres cachés restent invisibles pour les joueurs ; les PV des monstres ne sont montrés aux joueurs que sous forme d'état.
- **MOD** Fin de combat : XP répartie entre les participants, butin distribué.

### 5.5 Carte de combat

- **PA** Tout ce qui est listé en section 3.2 (cartes, calques, étages, lumière, vision, brouillard, portes, auras, règle, ping, dessin, notes).
- **MOD** Tokens liés aux fiches de personnage et de monstre : compteur de PV, états, taille selon la catégorie de taille de la créature.
- **MOD** Gabarits de zone 5e, construits sur l'outil « sort » de PA : cône, cube, cylindre, émanation, ligne, sphère, dimensionnés selon les règles 2024.
- **MOD** Règle des diagonales : chaque diagonale = 1,5 m par défaut (règle 2024), ou variante alternant 1,5 m et 3 m, au choix par campagne.
- **MOD** Sources de lumière et vision dans le noir pilotées par la fiche (torche, sort *Lumière*, vision dans le noir de l'espèce → vision et lumière de PA).

### 5.6 Compendium et contenu

- **MOD** Contenu du SRD 5.2.1 (2024) en français : 339 sorts, 341 monstres, équipement, objets magiques, 12 classes et leurs sous-classes, 9 espèces, historiques, dons, états, glossaire des règles (sources : section 7.6).
- **MOD** Recherche et filtres (sorts par classe / niveau / école, monstres par FP / type…) ; glisser-déposer vers une fiche, la carte ou le suivi d'initiative.
- **MOD** Éditeur de contenu maison : sorts, objets, monstres, espèces, classes, sous-classes, historiques, dons. Indispensable car le SRD 5.2.1 ne contient qu'une sous-classe par classe, 4 historiques et 17 dons.
- **MOD** Fiches « à compléter » pour le contenu hors SRD créé par l'import AideDD (section 6).
- **MOD** Import / export du contenu maison en paquets JSON.
- **MOD** Page d'attribution CC-BY (section 10).

### 5.7 Outils du MJ

- **MOD** Écran du MJ : notes privées, aide-mémoire (états, DD, abri, actions en combat).
- **MOD** Préparation de rencontres : budget d'XP par personnage selon la difficulté visée (faible, modérée, élevée), règles 2024.
- **MOD** PNJ (fiches allégées), monstres personnalisés (dupliquer puis modifier un monstre du SRD).
- **MOD** Documents à distribuer : textes et images partagés à tous ou à certains joueurs.
- **MOD** Tables aléatoires configurables (rencontres, noms, butin…).
- **MOD** Attribution d'XP ou de jalons ; objets et argent envoyés directement dans les inventaires des joueurs.
- **MOD** Ambiance sonore synchronisée (listes de lecture jouées pour tous).
- **CŒUR** Prise de contrôle d'un joueur par le MJ (section 4.2).

### 5.8 Chat, journal et notes

- **PA** Chat en temps réel.
- **MOD** Messages privés, paroles « en personnage », jets dans le texte `[[1d20+5]]`, commandes `/r` et `/w`.
- **MOD** Cartes riches dans le chat : attaque ou sort avec sa description et un bouton *Appliquer les dégâts*.
- **PA/MOD** Wiki de campagne construit sur les notes de PA : lieux, PNJ, factions, quêtes, avec visibilité par entrée et liens internes.
- **MOD** Suivi des quêtes et calendrier du monde de jeu.
- **PA/MOD** Notes personnelles des joueurs (lisibles par le MJ, voir section 4.1).
- Discord est utilisé à côté de l'application pour la voix ; aucune intégration prévue.

### 5.9 Page téléphone (C6)

- Page mobile pour les joueurs : connexion, choix du personnage.
- **Deux affichages, au choix du joueur** (modifiable à tout moment) :
  - **vue compacte** : plateau de dés et jets en un clic (tests, sauvegardes, attaques, sorts), modification rapide des PV, des ressources et des emplacements de sorts ;
  - **fiche complète** : toute la fiche de personnage, adaptée à l'écran du téléphone.
- Dés 3D en option.
- Notifications des jets demandés par le MJ et de la demande d'accord pour la prise de contrôle.
- La carte de combat n'est pas prévue sur téléphone.

### 5.10 Transverse

- Interface en français uniquement ; tous les textes passent par des clés `vue-i18n` pour pouvoir ajouter d'autres langues plus tard.
- Annuler / rétablir pour le MJ (PA), journal des actions du MJ faites au nom des joueurs.
- Sauvegardes automatiques (base de données + images).

## 6. Import, mise à jour et export des personnages AideDD

### 6.1 Format source

- Fichiers XML enregistrés par le **créateur de personnage 2024 d'AideDD** (`https://www.aidedd.org/dnd-creator/`), élément racine `<creator>`, version de format `0.8`, `confLang=fr`.
- Le créateur 2014 d'AideDD (`dnd-builder`) n'est **pas** pris en charge (décision).
- Le format n'est pas documenté : le lecteur est obtenu par rétro-ingénierie, versionné (`0.8`), tolérant aux balises absentes ou inconnues, et testé sur des fichiers d'exemple **fictifs** écrits à la main (multiclassé, haut niveau, sous-classe, manœuvres). Les vrais fichiers de joueurs restent dans `tests-prives/`, ignoré par git, et ne servent qu'à des tests locaux sautés en leur absence.
- Principaux champs : `name`, `class1/level1/voie1` et `class2/level2/voie2` (multiclassage, `voie` = sous-classe), `className`, `subClassName`, `XP`, `species`/`speciesName`, `lineage`, `back`/`backName`, `lang`, `align`, `str`…`cha` et les bonus `bstr`…`bcha`, `feats`, `invoc`, `manoeuv`, `option0..9`, `ritual`, `skillE` (expertise), `skillC` (compétences de classe), `skillB` (compétences d'historique), `armor`, `weapons` (paires nom / quantité), `tool`, attaques personnalisées (`cantNam/Bon/Dmg/Not`), `hp` (valeurs par niveau), `spells0..19`, `spellNote*`, `appearance`, `backstory`, `equipment` (texte libre), `attun1..3`, `cp/sp/ep/gp/pp`.
- Plusieurs champs sont des identifiants numériques (compétences, langues, alignement, classe, espèce, historique). Une table de correspondance identifiant ↔ nom est construite pour l'interopérabilité ; **aucun texte d'AideDD n'est copié**.
  Observation à confirmer : les identifiants de compétences semblent suivre l'ordre alphabétique anglais, en partant de 0 (6 = Perspicacité, 14 = Religion, ce qui correspond à l'historique Acolyte).

### 6.2 Règles de correspondance

Le créateur d'AideDD et Sénéchal suivent tous deux les règles 2024 : il n'y a pas de conversion entre éditions.

1. **Existe dans le SRD 5.2.1** → importé et relié à l'entrée du compendium. La correspondance des noms utilise une table d'alias pour les écarts entre la traduction d'AideDD et la traduction officielle du SRD.
2. **Absent du SRD** (contenu du Manuel des joueurs 2024 hors SRD, suppléments) → fiche de contenu maison « à compléter » créée avec le nom seul ; le joueur ou le MJ remplit les détails.
3. **Incohérent avec les règles** (par exemple une capacité au-dessus du niveau du personnage) → importé **désactivé** ; le MJ décide.
4. Champs en texte libre (équipement, apparence, histoire) → conservés en texte ; l'équipement est converti au mieux en objets d'inventaire.

Chaque import produit un **rapport** qui liste chaque élément et son traitement ; rien n'est appliqué en silence.

### 6.3 Mise à jour d'un personnage existant

- Cas typique : le personnage monte de niveau sur AideDD, puis le joueur réimporte le fichier sur le personnage existant.
- Les **données de construction** (niveaux de classe, caractéristiques, dons, sorts connus, maîtrises, liste d'équipement) sont reprises du fichier.
- L'**état de jeu** est conservé : PV actuels, emplacements et ressources utilisés, états, notes, changements d'inventaire faits en jeu, journal.
- Un aperçu des différences est affiché avant application ; les conflits sont tranchés par le joueur (avec validation du MJ si l'option de campagne est activée).

### 6.4 Export vers AideDD

- Produit un fichier XML `<creator>` qu'AideDD peut charger pour continuer à faire évoluer le personnage.
- Le dernier XML importé est conservé tel quel ; à l'export, les champs connus sont mis à jour et les champs inconnus sont préservés, pour que les allers-retours ne perdent aucune donnée.
- Les éléments importés désactivés gardent leur valeur d'origine à l'export.

### 6.5 Exemple : `Vael'khor (Khel).xml`

| Élément AideDD | Traitement |
|---|---|
| Occultiste niveau 1, historique Acolyte | Importé (SRD) |
| Armure de cuir, serpe, 2 dagues, 23 po, matériel de calligraphe | Importé (SRD) |
| Sorts : *Compréhension des langues*, *Flamme sacrée*, *Lumière*, *Soins* | Importé (SRD) |
| *Main de mage* | Importé (SRD), par la table d'alias si le nom d'AideDD diffère de la traduction officielle |
| Goliath (ascendance des géants des nuages) | Importé (SRD 5.2.1) |
| *Glas*, *Tentacules de Hadar* | Hors SRD → sorts « à compléter » |
| +2 CHA / +1 SAG donnés par l'historique | Importés (règle 2024) |
| Don *Initié à la magie* (don d'origine de l'Acolyte) | Importé (SRD) |
| *Pacte de la lame* au niveau 1 (manifestation occulte) | Importé (SRD) : valide dès le niveau 1 en 2024 |
| Compétences, langues, alignement (identifiants numériques) | Résolus grâce à la table de correspondance |

## 7. Architecture

### 7.1 Vue d'ensemble

```
 Navigateur (ordinateur / téléphone)             Serveur (Python)
 ┌────────────────────────────────────┐         ┌──────────────────────────────────┐
 │ Client PlanarAlly (Vue 3 + TS)     │ Socket  │ Serveur PlanarAlly (aiohttp)     │
 │  ├─ carte, lumière, vision, brouil.│  .IO    │  ├─ auth, salles, droits d'accès │
 │  ├─ dés 3D (animation seulement)   │◄───────►│  ├─ tirage des dés (C1, CSPRNG)  │
 │  └─ mods Sénéchal                  │         │  ├─ prise de contrôle + journal  │
 │      ├─ srd-2024 (compendium)      │         │  ├─ blocs de données (droits)    │
 │      ├─ rules-5e (moteur)          │         │  └─ peewee → SQLite              │
 │      ├─ sheet, combat, gm-tools    │         └──────────────────────────────────┘
 │      └─ import-aidedd              │           Images : disque local (ou S3)
 └────────────────────────────────────┘
```

### 7.2 Organisation du dépôt

```
senechal/
├─ client/            client PlanarAlly (fork)
├─ server/            serveur PlanarAlly (fork)
├─ mod-api/           types de l'API de mods PlanarAlly (fork)
├─ mods/              notre espace de travail npm (workspaces)
│  ├─ bonjour/               mod de test de la chaîne des mods (lot 0)
│  ├─ packages/rules-5e      moteur de règles en TypeScript pur (sans interface)
│  ├─ packages/srd-data      scripts d'import du SRD 5.2.1 et données générées
│  ├─ packages/aidedd        lecture / conversion / export du XML AideDD (sans interface)
│  ├─ srd-2024/              mod : compendium + schéma de personnage
│  ├─ sheet/                 mod : fiche, création, montée de niveau, combat et outils du MJ
│  │                         (lot 4 : intégrée à la fiche plutôt qu'en mod séparé, pour ne charger qu'une fois
│  │                         les données du SRD et accéder directement aux fiches)
│  ├─ gm-tools/              mod : écran du MJ, rencontres, tables, documents, audio
│  └─ import-aidedd/         mod : interface d'import / mise à jour / export
├─ e2e/               tests de bout en bout (Playwright)
├─ scripts/           environnement de dev, préparation, test de fumée HTTP
├─ docs/              PLAN.md, core-changes.md, outils-mj.md, mentions légales
├─ deploy/            Docker Compose, configuration de production, hôte virtuel Apache, script d'installation
└─ tests-prives/      fichiers réels de joueurs, jamais versionnés (ignoré par git)
```

Les identifiants des mods sont préfixés par `senechal.` (par exemple `senechal.srd-2024`, `senechal.sheet`).

### 7.3 Moteur de règles

- Paquet TypeScript pur, sans interface ni dépendance à PlanarAlly, donc entièrement testable unitairement.
- Entrée : la construction du personnage enregistrée (ses choix) + le compendium + les effets actifs. Sortie : un personnage évalué (chaque valeur dérivée avec son détail, par exemple « CA 15 = 11 cuir + 2 Dex + 2 bouclier »).
- Les corrections manuelles sont stockées à part et l'emportent toujours.
- Les profils de monstres utilisent la même évaluation (attaques, sauvegardes, DD).

### 7.4 Déroulement d'un jet (C1 + C2)

1. Le client remplace les variables (`{str}`, maîtrise…) par leurs valeurs et envoie l'expression numérique avec un libellé et une visibilité.
2. Le serveur analyse l'expression, tire les dés avec un générateur cryptographiquement sûr, enregistre le jet et le diffuse selon sa visibilité.
3. Les clients jouent l'animation 3D imposée sur les faces tirées par le serveur (ou affichent le résultat en 2D).
4. L'historique affiche toujours l'expression résolue, donc les modificateurs restent vérifiables.

### 7.5 Visibilité des données

- Profils de monstres, notes du MJ et tokens cachés sont stockés dans des blocs de données / formes avec un accès `dm` : le serveur ne les envoie jamais aux joueurs. Les masquer seulement dans l'interface ne suffit pas.
- Fiches des joueurs : lecture / écriture par le propriétaire et le MJ ; les autres joueurs ne voient qu'un résumé public (nom s'il est révélé, états visibles, état des PV).

### 7.6 Données de contenu

- Structure et valeurs de jeu : `5e-bits/5e-srd-api`, paquet `5e-database`, dossier `src/2024/en` (code MIT ; contenu SRD 5.2.1 sous CC-BY-4.0). Ces données n'existent pas en français.
- Texte français : extrait du SRD 5.2.1 officiel en français (PDF publié par Wizards of the Coast le 08/12/2025, CC-BY-4.0), puis rapproché entrée par entrée des données anglaises. Contrôles automatiques : nombre d'entrées par catégorie, champs manquants, entrées non rapprochées.
- Le tout est converti à la compilation vers notre schéma de compendium ; les données anglaises sont conservées dans le dépôt pour les traductions futures.

## 8. Versions des composants

Mises à jour faites au lot 0 (21/12/2026). Tout est à la dernière version, sauf quatre exceptions justifiées :

| Composant | Dans PlanarAlly `dev` | Retenu | Remarques |
|---|---|---|---|
| Node.js | 24 (CI, Docker) | 26 LTS | CI et image Docker en Node 26 |
| Python | 3.13 (Docker) | 3.15 | CI, Docker et poste de dev en 3.15 ; `requires-python` reste celui de PlanarAlly pour ne pas changer les règles de Ruff sur son code |
| TypeScript | 6.0.3 | 6.0.3 | **Exception** : vue-tsc (même 3.4.4, la dernière) ne fonctionne pas avec TypeScript 7 |
| sass-embedded | 1.108.2 | 1.109.0 | **Exception** : Vite 8 n'accepte que Sass 1.x |
| peewee | 3.19.0 | 3.19.0 | **Exception** : peewee 4 supprime `SqliteExtDatabase`, utilisé par le cœur de PlanarAlly |
| vue-toastification | 2.0.0-rc.5 | 2.0.0-rc.5 | **Exception apparente** : seule version pour Vue 3 (la « 1.7.14 » d'npm est la branche Vue 2) |
| Vue, Vite, vue-router, vue-i18n, vue-tsc, Babylon.js, oxlint, oxfmt… | — | dernières | Mises à jour mineures |
| python-socketio / python-engineio / ruff | 5.19.0 / 4.15.2 / 0.17.6 | 5.20.0 / 4.15.3 / 0.17.8 | Dépendances indirectes aussi mises à jour (`uv lock --upgrade`) |
| Playwright | — | 1.66.1 | Ajouté pour les tests de bout en bout |

Le détail et les conditions pour lever chaque exception sont dans `docs/core-changes.md`.
Dependabot (intégré à GitHub) propose chaque semaine les mises à jour ; les versions majeures incompatibles ci-dessus sont ignorées.

## 9. Hébergement et sécurité

- Serveur public du propriétaire (`dedi02`, Ubuntu) : https://senechal.codebfu.fr. Procédure complète dans `deploy/README.md`.
- Docker Compose : conteneur `senechal` qui n'écoute que sur `127.0.0.1:8100` ; données dans `/var/lib/senechal` (base SQLite, `config.toml`, images, mods).
- Apache, déjà présent sur le serveur, sert le HTTPS et relaie vers le conteneur, WebSocket compris. Certificat Let's Encrypt obtenu par validation DNS Cloudflare, renouvelé par certbot. Enregistrement DNS sans le proxy Cloudflare.
- Comptes identifiant / mot de passe (PlanarAlly, bcrypt). **Inscriptions fermées** (`allow_signups = false`) dès l'installation : un seul compte `admin`, créé par `deploy/installer.sh`, crée les comptes du MJ et des joueurs depuis la page d'administration.
- CORS restreint à l'adresse publique ; aucune statistique envoyée aux serveurs de PlanarAlly.
- Journaux Docker bornés (`max-size` 50m × `max-file` 3).
- Lot 6 : jail fail2ban `senechal` (en plus de la limite intégrée et du jail `sshd` existant), sauvegardes quotidiennes locales sur dedi02 (7 quotidiennes, 4 hebdomadaires) et restauration, décrites dans `deploy/README.md`.

## 10. Aspects légaux

- Contenu du **SRD 5.2.1** sous CC-BY-4.0 : la mention d'attribution exigée est reproduite mot pour mot dans l'application et dans le dépôt, sans autre attribution à Wizards of the Coast (dans l'application, la version française de la page « Informations légales » du PDF français). L'application se présente comme « compatible avec la cinquième édition » ; aucun logo ni élément propre à Wizards of the Coast.
- **Aucun contenu hors SRD** n'est livré dans le dépôt ; ce contenu n'existe que sous forme de contenu maison saisi par les utilisateurs dans leur propre instance.
- **PlanarAlly** (MIT) : licence et mention de copyright conservées. **5e-srd-api** (MIT) : mention conservée.
- **Mods 5e d'exemple de PlanarAlly** : pas de licence de code → inspiration uniquement, aucun code copié.
- **AideDD** : seuls les fichiers exportés par l'utilisateur lui-même sont lus ; les tables identifiant ↔ nom servent à l'interopérabilité ; aucune description, aucun texte ni aucune base de données d'AideDD n'est copié ou aspiré. Même règle pour D&D Beyond et 5e.tools : aucune aspiration.
- Nom du projet : « D&D » est une marque de Wizards of the Coast et le dépôt est public, donc le projet porte un nom neutre, Sénéchal. Le README et la page « À propos » portent la mention « Projet non officiel, non affilié à Wizards of the Coast ».
- **Fichiers de joueurs** : jamais versionnés ; seuls des fichiers fictifs servent de jeux de test publics.

## 11. Lots de travail

Tout est livré ensemble en v1 ; les lots définissent l'ordre de construction et les points de contrôle.

| Lot | Contenu | Critères de fin |
|---|---|---|
| 0 | Fork depuis `dev` de PlanarAlly (historique conservé, dépôt distant `upstream`), mise à jour des dépendances, intégration continue GitHub Actions (lint, vérification de types, tests unitaires, build), environnement de dev sur `D:`, espace de travail des mods avec un mod « hello world » | PlanarAlly tourne en local avec les dépendances à jour, les tests existants passent, le mod « hello world » se charge |
| 1 | Modifications du cœur C1 à C8 | Tests de bout en bout MJ + joueur : dés tirés par le serveur avec 3D imposée, prise de contrôle avec accord sous 30 s et reprise de la main par le joueur, règles des noms de tokens, jets pour un joueur précis, squelette de la page téléphone |
| 2 | Données SRD 5.2.1 (texte français extrait du PDF officiel) + moteur de règles 2024 | Compendium consultable en français ; tests unitaires du moteur par classe et par niveau (valeurs dérivées, emplacements, repos, effets) |
| 3 | Fiche de personnage (création, montée de niveau, inventaire, sorts, effets), y compris ses deux affichages téléphone + import / mise à jour / export AideDD | Un personnage complet créé puis monté de niveau, utilisable aussi sur téléphone ; le fichier AideDD d'exemple s'importe avec le rapport attendu et fait l'aller-retour sans perte |
| 4 | Automatisation du combat | Un combat complet scénarisé (initiative, attaques, sorts, sauvegardes, concentration, états, jets contre la mort) passe de bout en bout |
| 5 | Outils du MJ, journal / wiki, documents à distribuer, tables aléatoires, préparation de rencontres, audio | Liste de contrôle du MJ validée |
| 6 | Durcissement, tests de séance complète (MJ + 4 joueurs + téléphone), packaging Docker, déploiement, sauvegardes, documentation utilisateur (en français) | Séance de test jouée sur le serveur public |

### Avancement

| Lot | État | Détail |
|---|---|---|
| 0 | Réalisé le 21/12/2026, publié sur GitHub (`codebfu/senechal`) | Dépendances à jour (section 8) ; 101 tests client, lint, types, formatage et build OK ; serveur Python 3.15 OK (Ruff, test de fumée HTTP) ; mod `senechal.bonjour` chargé dans une vraie partie (test Playwright) ; CI GitHub Actions et Dependabot écrits |
| 1 (en cours) | C1, C2, C5, C7 (dés), C4 (noms), C8 (connexion), C3 (prise de contrôle) et C6 (squelette de la page téléphone) faits le 21/12/2026, non publiés | Dés tirés par le serveur et visibles selon le partage (tous, MJ, joueurs choisis, pour soi) ; jets manuels marqués, interdits si le MJ le décide ; animation 3D qui tombe sur les faces du serveur ; historique rechargé depuis le serveur ; noms de tokens envoyés aux seuls propriétaires et au MJ, nom imposé par le MJ ; 5 échecs de connexion en 15 minutes bloquent l'adresse IP et le compte ; prise de contrôle avec accord ou accord automatique au bout de 30 secondes, joueur en lecture seule avec journal et « Reprendre la main », jets du MJ au nom du joueur, « voir comme » signalé au joueur ; page téléphone ouverte automatiquement sur téléphone (choix du token, dés, derniers jets, réponse au MJ). 113 tests client, 40 tests serveur, 18 tests Playwright. À publier après accord |
| 2 | Réalisé le 22/12/2026 | `packages/srd-data` : texte français extrait du PDF officiel et rapproché de 5e-database par les valeurs de jeu (339 sorts, 341 créatures, 277 objets magiques, 182 pièces d'équipement, 12 classes, 12 sous-classes, 232 aptitudes, 9 espèces, 4 historiques, 17 dons, 15 états, chapitres de règles) ; écarts restants listés dans `data/report.json`. `packages/rules-5e` : effets et modificateurs, 15 états et épuisement, fiche dérivée, emplacements (classe unique, multiclassage, pacte), dégâts et défenses, jets contre la mort, concentration, attaques d'arme, repos 2024, budget de rencontre ; testé contre les tables du SRD (emplacements de chaque classe à chaque niveau, PX de chaque créature). Mod `senechal.srd-2024` : compendium en français (1 647 entrées), paquet `.pam` via `scripts/paquets_mods.py`. 60 tests unitaires, test Playwright du compendium. Le détail des valeurs dérivées (« CA 15 = 11 cuir + 2 Dex + 2 bouclier ») arrive avec la fiche au lot 3 |
| 3 | Réalisé le 22/12/2026 | `packages/character` : construction séparée de l'état de jeu, évaluation par le moteur (CA détaillée, attaques générées depuis les armes, maîtrises d'armes et d'armures, effets automatiques des aptitudes et dons du SRD), création guidée (achat de points, tableau standard, 4d6, historique 2024 avec don d'origine) et montée de niveau (PV moyenne ou jet, sous-classe, amélioration ou don, prérequis de multiclassage). `packages/aidedd` : import avec rapport (SRD, « à compléter », désactivé, conservé), mise à jour qui garde l'état de jeu, export qui ne réécrit que les champs modifiés (aller-retour identique au fichier d'origine, vérifié sur le fichier d'exemple réel en local). Mod `senechal.sheet` : fiche attachée au token (propriétaire et MJ), jets en un clic tirés par le serveur, PV, jets contre la mort, repos, états et épuisement, sorts et emplacements, inventaire et harmonisation, effets et valeurs imposées. Page téléphone : vue compacte ou fiche complète, synchronisée avec l'ordinateur. Tests : 21 unitaires (character, aidedd), 21 Playwright. Reste pour plus tard : fiches alternatives (familiers, Forme sauvage) et éditeur de contenu maison (lot 5) ; correspondance des identifiants de langues et d'alignement AideDD à confirmer |
| 4 | Réalisé le 22/12/2026 | Dans le mod `senechal.sheet` (voir l'arborescence). `packages/character` : créatures liées aux monstres du SRD (CA, sauvegardes, défenses, immunités d'états, actions d'attaque et de sauvegarde, dégâts conditionnels « si avantage » reconnus), dégâts aux personnages et créatures (défenses, PV temporaires, échecs de jets contre la mort à 0 PV, mort instantanée, fin de concentration à 0 PV), mode d'attaque combinant les effets de l'attaquant et de la cible, critiques, durées d'états et d'effets en rounds, concentration, dégâts des sorts (sorts mineurs selon le niveau, emplacements supérieurs), demandes de jets fusionnées entre clients. Panneau de combat du MJ (ouvert au début du combat ou par clic droit) : initiative lancée pour tous (le joueur lance la sienne), CA, PV et états, attaques et sorts de l'acteur contre les cibles cochées, dégâts appliqués en un clic, sauvegardes demandées avec dégâts (moitié si réussite) et état en cas d'échec, sauvegardes des créatures lancées par le MJ, jet de concentration demandé après des dégâts, jet contre la mort demandé au début du tour d'un personnage à 0 PV, fin des durées en fin de tour, « Lancer à sa place » pour un joueur absent, journal. Le joueur répond aux demandes depuis l'ordinateur (fenêtre « Jets demandés par le MJ ») ou le téléphone. « Lier à une créature du SRD… » par clic droit (PV moyens). Tests : 24 unitaires (character), 23 Playwright dont un combat complet MJ + joueur + téléphone. Reste pour plus tard : suivi action / action bonus / réaction, actions et résistances légendaires, mise en évidence des tokens dans une zone, icônes d'états sur les tokens, surprise, cartes de chat, XP de fin de combat, sorts des monstres |
| 5 | Réalisé le 22/12/2026 | Dans le mod `senechal.sheet` (version 0.3.0) ; liste de contrôle du MJ dans `docs/outils-mj.md`. Boutons des mods dans le menu de gauche (C9) et menu contextuel toujours visible en entier (C10). `packages/character` : contenu maison (sorts, objets, créatures, dons, espèces, historiques, sous-classes, autres) branché sur la fiche, le combat et les liens de créatures ; tables aléatoires, PX et récompenses, difficulté des rencontres 2024, liens du journal, Forme sauvage et Métamorphose. Outils : écran du MJ (notes, aide-mémoire, groupe, export / import de la campagne), contenu maison (éditeur, duplication du SRD, paquets JSON), groupe et récompenses, rencontres, tables aléatoires, journal / wiki (public et secret, quêtes, date, prochaine séance), documents (pour tous ou pour un personnage), ambiance sonore synchronisée ; fiche de compagnon pour le joueur ; le téléphone tient compte du contenu maison. Tests : 36 unitaires (character), 25 Playwright dont la liste de contrôle du MJ avec deux joueurs. Reste pour plus tard : fiches de créatures maison plus riches (sorts), import de tables depuis un fichier, cartes et notes créées par les outils (pas d'API pour créer des formes) |
| 6 | Réalisé le 22/12/2026, sauf la séance réelle | Déploiement anticipé le 21/12/2026 sur https://senechal.codebfu.fr (Docker, Apache, Let's Encrypt), inscriptions fermées. Durcissement : jail fail2ban `senechal` (10 échecs de connexion en une heure → 6 h de bannissement, en plus de la limite intégrée C8 ; SSH déjà couvert par le jail `sshd`), sauvegarde quotidienne locale (base copiée à chaud et vérifiée, images, mods ; 7 quotidiennes, 4 hebdomadaires) et restauration testée en production. Interface entièrement en français (C12) : 242 clés manquantes de PlanarAlly et les textes écrits en dur (tableau de bord, administration, mods, notes, outils, notifications). Documentation : `docs/guide-joueur.md`, `docs/guide-mj.md`. Tests : séance complète MJ + 4 joueurs + téléphone (création des personnages, groupe, journal, document, initiative et sauvegarde de tous, PX) et interface en français, en local ; 28 tests Playwright. Choix du 22/12/2026 : pas de comptes de test en production, la séance de test sur le serveur public est la première vraie séance du groupe |

## 12. Stratégie de tests

- **Tests unitaires (Vitest) :** moteur de règles (cas de référence par classe, niveau, multiclassage, effets), analyse des expressions de dés, lecture / conversion / export AideDD (avec des fichiers fictifs comme jeux de test).
- **Test de fumée HTTP :** `scripts/smoke_http.py` (inscription, connexion, campagne, export), lancé en CI et après chaque mise à jour du serveur.
- **Tests serveur (pytest) :** tirage et visibilité des dés, prise de contrôle et délai d'accord, droits d'accès aux blocs de données.
- **Tests de bout en bout (Playwright) :** plusieurs contextes de navigateur (MJ + 4 joueurs, dont un en affichage téléphone) pour vérifier ce que chaque rôle voit et peut faire.
- **Intégration continue :** chaque push et chaque pull request lance le lint, la vérification de types, les tests unitaires et de bout en bout, et le build.

## 13. Risques

| Risque | Parade |
|---|---|
| L'API de mods 0.8 n'est pas publiée et peut changer | Commit de PlanarAlly figé ; une fine couche d'adaptation entre nos mods et l'API |
| Conflits de fusion avec PlanarAlly | Modifications du cœur petites, isolées et documentées dans `docs/core-changes.md` ; fusions régulières |
| Périmètre de la v1 très large | Lots de travail avec critères de fin et démonstration à chaque point de contrôle |
| Les exceptions de règles sont sans fin | Moteur d'effets générique + correction manuelle partout ; l'application aide, ne bloque jamais |
| Le format AideDD, non documenté, peut changer | Lecteur versionné et tolérant ; jeux de test ; rapport d'import |
| Extraction du texte français depuis le PDF du SRD 5.2.1 | Rapprochement avec les données anglaises de 5e-bits, contrôles automatiques, relecture par échantillons ; corrections manuelles possibles dans les données générées |
| Incompatibilités TypeScript 7 / peewee 4 | Constatées au lot 0 : repli sur TypeScript 6.0.3 et peewee 3.19.0, documenté dans `docs/core-changes.md` |
| Imposer le résultat des dés 3D | Prototype tôt dans le lot 1 ; repli en 2D |

## 14. Points ouverts

Aucun pour l'instant.

### Points tranchés

- Règles : 2024, référence SRD 5.2.1 (21/12/2026, à la place des règles 2014 retenues au départ).
- Nom du projet : Sénéchal ; dépôt `codebfu/senechal` ; mods préfixés `senechal.`.
- Documentation, commentaires et messages de commit en français.
- Aucun fichier réel de joueur dans le dépôt public ; jeux de test fictifs.
- Prise de contrôle par le MJ : accord automatique après 30 s, y compris si le joueur est hors ligne ; le joueur peut reprendre la main à tout moment (section 4.2).
- Noms de tokens masqués : les autres joueurs ne voient aucun nom (section 4.3).
- Page téléphone : vue compacte ou fiche complète, au choix du joueur (section 5.9).
- Hébergement : serveur `dedi02`, https://senechal.codebfu.fr, Apache + Let's Encrypt ; un compte `admin` crée les autres comptes (section 9).

## 15. Références

- PlanarAlly — https://github.com/Kruptein/PlanarAlly (MIT)
- Mods d'exemple PlanarAlly (inspiration uniquement, pas de licence de code) — https://github.com/Kruptein/planarally-mods
- 5e SRD API / 5e-database — https://github.com/5e-bits/5e-srd-api (MIT ; contenu SRD sous CC-BY-4.0)
- SRD 5.2.1, dont la version française — https://www.dndbeyond.com/srd
- CC-BY-4.0 — https://creativecommons.org/licenses/by/4.0/legalcode
- Créateur de personnage 2024 d'AideDD — https://www.aidedd.org/dnd-creator/
