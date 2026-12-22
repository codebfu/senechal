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
| `server/pyproject.toml`, `server/uv.lock` | python-socketio 5.20.0, python-engineio 4.15.3, ruff 0.17.8 ; dépendances indirectes mises à jour ; pytest 9.2.0 (dev) et section `[tool.pytest.ini_options]` pour les tests Sénéchal (`server/tests/`) | Reprendre les versions les plus récentes, garder pytest et sa section, puis `uv lock --upgrade` |

## Modifications du cœur (C1 à C13)

Les modifications du cœur prévues dans `docs/PLAN.md` (section 3.4). Le code Sénéchal est rangé à part autant que possible :
`server/src/senechal/`, `server/src/api/socket/senechal/`, `client/src/senechal/` ; les fichiers d'origine n'appellent que ce code.
Les ajouts dans les fichiers d'origine sont signalés par un commentaire « Sénéchal ».

### Lot 1 — dés tirés par le serveur (C1), animation 3D forcée (C2), partage avec des joueurs choisis (C5), jets manuels

**Fonctionnement.** Le client résout les variables et le calcul, puis envoie l'expression au serveur (`Dice.Roll`, avec accusé de réception).
Le serveur tire les dés (`secrets`), enregistre le jet (table `senechal_dice_roll`) et l'envoie aux seuls joueurs autorisés à le voir.
`Dice.History` renvoie à l'ouverture de la partie les 100 derniers jets visibles.
Règles de visibilité : le lanceur et le joueur concerné voient toujours le jet ; « Tous » → tout le monde ; un MJ voit tout sauf le jet « Aucun » d'un autre MJ ; « Joueurs » → les joueurs choisis (et le MJ).
Jets manuels : le joueur saisit les valeurs de ses vrais dés, que le serveur vérifie ; le jet est marqué « manuel » pour tous ; le MJ peut les interdire (paramètres MJ → Fonctionnalités).
L'animation 3D rejoue une simulation physique faite à l'avance, en tournant chaque dé par une symétrie pour qu'il tombe sur la face tirée par le serveur.

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `server/src/api/socket/dice.py` | Réécrit : `Dice.Roll` tire les dés côté serveur et répond par accusé de réception ; `Dice.History` | Garder notre version, reporter à la main les évolutions de PlanarAlly |
| `server/src/api/models/dice/roll.py` | `DiceShareWith` accepte `"players"` ; `DiceRollResult` enrichi (`id`, `rolledBy`, `targets`, `manual`, `timestamp`) ; `DiceRollRequest`, `DiceRollResponse`, `DiceHistory` | Idem |
| `server/src/api/models/room/info/__init__.py` | `RoomFeatures.manualDice` | Garder le champ |
| `server/src/api/socket/location.py` | Envoie `manualDice` dans les fonctionnalités de la campagne | Garder l'argument et l'import |
| `server/src/api/socket/__init__.py` | Charge les gestionnaires `senechal` | Garder la ligne |
| `server/src/api/http/__init__.py` | L'arrivée d'un joueur invité est annoncée à tous les participants connectés, et plus seulement au MJ (pour pouvoir lui destiner un jet sans recharger la page) | Garder `get_sids(room=room)` |
| `client/src/apiTypes.ts` | Types ci-dessus, **modifiés à la main** : `server/generate_types.sh` reformate tout le fichier avec les versions installées de pydantic2ts / json2ts | Reprendre le fichier de PlanarAlly puis rajouter nos types ; ou régénérer et accepter le reformatage |
| `client/src/game/tools/variants/dice.ts` | `roll()` demande le jet au serveur (plus de `rollString` local) ; options `targets` et `manual` ; `resolve()` séparé ; renvoie aussi `meta` | Garder notre `roll()` |
| `client/src/game/systems/dice/index.ts`, `events.ts`, `emits.ts`, `state.ts` | Historique avec les informations du jet (`meta`) et dédoublonné ; chargement de l'historique du serveur (et du dernier jet du joueur) ; toasts étiquetés ; `animate3d` via `senechal/dice/forced3d` ; option de partage `"players"`, destinataires, mode manuel | Garder nos ajouts |
| `client/src/game/ui/tools/dice/DiceCore.vue` | Options Sénéchal (`DiceOptions`), étiquettes dans l'historique, branche des jets manuels, libellé « Joueurs » | Garder nos ajouts |
| `client/src/game/ui/toasts/DiceRollToast.vue` | Étiquettes du jet | Garder nos ajouts |
| `client/src/game/systems/room/*.ts`, `client/src/game/ui/settings/dm/FeatureSettings.vue` | Réglage « Jets manuels » de la campagne | Garder nos ajouts |
| `client/src/mods/dice.ts` | Transmet `targets` et les informations du jet au toast | Garder nos ajouts |
| `mod-api/src/index.ts`, `mod-api/src/systems.ts` | `DiceShareWith` et `shareResult` acceptent `"players"` ; `DiceRollOptions.targets` (C7) | Garder nos ajouts |
| `client/src/i18n.ts`, `client/.env` | Langue par défaut française ; textes Sénéchal (`client/src/senechal/locales/fr.json`) fusionnés dans les messages, avec repli sur le français | Garder nos ajouts |

**Membres internes utilisés.** `client/src/senechal/dice/forced3d.ts` utilise des membres non publics de `DiceThrower` (`@planarally/dice` 0.9) : `meshMap`, `createDie`, `thresholds`, `stableFrames`, `clearAfter`, ainsi que `_step` du moteur physique de Babylon.
La table des valeurs des faces (`FACE_VALUES`) est recopiée de la bibliothèque, qui ne l'exporte pas.
À revérifier à chaque mise à jour de `@planarally/dice` ou de Babylon : le test `e2e/tests/des-3d.spec.ts` échoue si l'animation retombe en 2D.

**Maillages des dés.** `server/static/all_dice.babylon` n'est pas parfaitement régulier : sommets dupliqués de façon inégale, d12 décalé par rapport à son origine, d10 et d100 asymétriques (jusqu'à 6 % du rayon).
La géométrie en tient compte (centre calculé sur les sommets distincts, translation de recentrage, tolérance de 10 %), et `client/test/senechal/dice/geometry.test.ts` vérifie toutes les paires de faces de chaque dé du fichier réel.

### Lot 1 — noms des tokens (C4)

Le nom d'un token n'est envoyé qu'à ses propriétaires et au MJ : les autres joueurs reçoivent une chaîne vide (PlanarAlly envoyait « ? »), et l'initiative n'affiche rien pour eux.
Les nouveaux tokens ont un nom caché par défaut ; le propriétaire ou le MJ peut le révéler (œil des propriétés).
Le MJ peut imposer un nom (case « Nom imposé » des propriétés) : les propriétaires ne peuvent alors ni le changer, ni le montrer ou le cacher ;
le serveur refuse leurs modifications et leur renvoie la valeur en vigueur. Les verrous sont dans la table `senechal_shape_name` (`server/src/senechal/names.py`, `server/src/api/socket/senechal/shape.py`, `client/src/senechal/names/`).

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `server/src/transform/to_api/shape.py` | Nom vide (au lieu de « ? ») pour les joueurs qui ne doivent pas le voir | Garder `HIDDEN_NAME` et ne pas remplacer un nom caché par « Unknown Shape » |
| `server/src/api/socket/shape/options.py` | `set_name` et `set_name_visible` refusent les modifications d'un nom imposé ; nom vide au lieu de « ? » quand le nom redevient caché | Garder nos blocs |
| `client/src/game/systems/properties/state.ts` | `nameVisible` à `false` par défaut | Garder `false` |
| `client/src/game/ui/initiative/Initiative.vue` | Nom vide au lieu de « ? » | Garder la chaîne vide |
| `client/src/game/ui/tools/dice/DiceAutoComplete.vue`, `DiceMacroMenu.vue` | Initiale d'un nom vide : « · » au lieu d'une erreur | Garder la protection |
| `client/src/game/ui/settings/shape/PropertySettings.vue` | Case « Nom imposé » (MJ) ; nom et visibilité non modifiables par les joueurs quand le nom est imposé | Garder nos ajouts |
| `client/src/game/api/events.ts` | Charge les évènements Sénéchal (`client/src/senechal/events.ts`) | Garder la ligne |

Les tables Sénéchal ne font pas partie de l'export de campagne de PlanarAlly (`.pac`) : un export puis un import perd l'historique des dés, le réglage des jets manuels et les noms imposés.

### Lot 1 — prise de contrôle d'un joueur par le MJ (C3)

« Jouer en tant que » : le MJ demande le contrôle d'un joueur (menu « Prise de contrôle ») ; le joueur accepte ou refuse, et sans réponse au bout de 30 secondes,
même hors ligne, le contrôle est accordé (minuterie du serveur, et vérification à chaque lecture de l'état). Pendant la prise de contrôle, l'écran du joueur est en
lecture seule (calque qui intercepte souris et clavier) avec le journal des actions du MJ et un bouton « Reprendre la main » ; le serveur refuse ses jets de dés.
Le MJ lance les dés au nom du joueur (`asPlayer` de `Dice.Roll`, choix « Lancer pour » de l'outil de dés) ; ses jets et ses déplacements des tokens du joueur
sont notés au journal. Tous les participants voient quels joueurs sont contrôlés. Les tables sont `senechal_takeover` et `senechal_takeover_action`
(`server/src/senechal/takeover.py`, `server/src/api/socket/senechal/takeover.py`, `client/src/senechal/takeover/`).

« Voir comme » : accès direct, sans accord, mais le joueur voit « X voit votre écran ». Le MJ passe en mode faux joueur de PlanarAlly, avec les accès du seul
joueur choisi (vision, tokens possédés). Le serveur oublie « voir comme » quand le MJ se déconnecte. Les notes privées du joueur ne sont pas encore filtrées
en « voir comme » : le MJ continue de voir les notes auxquelles il a accès (à reprendre avec les fiches, lot 2).

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `server/src/api/models/dice/roll.py`, `server/src/api/socket/dice.py` | Champ `asPlayer` ; jet au nom du joueur contrôlé et journal ; refus des jets d'un joueur contrôlé | Garder nos blocs |
| `server/src/api/socket/shape/__init__.py` | `update_shape_positions` note au journal les déplacements faits par le MJ | Garder l'appel à `log_dm_moves` |
| `server/src/api/socket/connection.py` | La déconnexion arrête « voir comme » | Garder l'appel à `forget_view_as` |
| `client/src/game/systems/access/index.ts` | `_hasAccessTo` avec les accès du joueur regardé ; `refreshOwnedStates()` | Garder nos blocs |
| `client/src/game/tools/variants/dice.ts` | Envoie `asPlayer` | Garder la ligne |
| `client/src/game/Game.vue`, `client/src/game/ui/menu/MenuBar.vue` | Montent `TakeoverLayer` (hors de `#ui`) et `TakeoverMenu` | Garder nos lignes |

### Lot 1 — page téléphone (C6, squelette)

Sur un téléphone (écran tactile étroit), `/game/:creator/:room` redirige vers `/telephone/:creator/:room`, sauf si le joueur a choisi « Vue normale »
(retenu dans le navigateur, effacé par « Page téléphone » du menu). La page ouvre sa propre connexion Socket.IO et ne demande pas la carte :
`Senechal.Phone.Info` (campagne, dés activés, tokens dont le joueur a l'accès complet), historique des dés, prises de contrôle.
On y choisit son token, lance les dés (tirés par le serveur, partage tous / MJ / moi seul), voit les derniers jets et répond au MJ
(accepter, refuser, reprendre la main ; le téléphone vibre à la demande). La fiche de personnage (vue compacte ou complète) est arrivée au lot 3 (voir plus bas),
les jets demandés par le MJ au lot 4 (`server/src/api/socket/senechal/phone.py`, `client/src/senechal/phone/`).

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `client/src/router/bootstrap.ts` | Route `phone` et garde `phoneRedirect` sur la route `game` | Garder nos ajouts |
| `client/src/game/ui/menu/MenuBar.vue` | Entrée « Page téléphone » | Garder nos lignes |

### Lot 1 — limitation des tentatives de connexion (C8)

Après 5 échecs en 15 minutes, la connexion est refusée (HTTP 429, en-tête `Retry-After`) pour le reste de la fenêtre, depuis la même adresse IP et pour le même compte, même avec le bon mot de passe.
Une connexion réussie remet à zéro le compteur du compte, pas celui de l'adresse. Les compteurs sont en mémoire (`server/src/senechal/ratelimit.py`) et repartent de zéro au redémarrage.
L'adresse du client est lue dans `X-Forwarded-For` (la plus à droite qui n'est pas un mandataire de confiance) seulement si la connexion vient d'un mandataire de confiance :
par défaut la boucle locale et les réseaux privés (Apache, passerelle Docker), modifiable avec la variable d'environnement `SENECHAL_TRUSTED_PROXIES`.
Chaque échec et chaque refus est journalisé (`Failed login for … from …`, `Login blocked for … from …`), pour fail2ban (lot 6).

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `server/src/api/http/auth.py` | `login` : contrôle et comptage des échecs, journalisation, message d'échec en français (corps de la réponse) | Garder notre bloc dans `login` |

### Lot 3 — fiche de personnage sur la page téléphone

La page téléphone affiche la fiche du token choisi (DataBlock `personnage` du mod `senechal.sheet`), en vue compacte ou
complète au choix du joueur, avec les mêmes calculs que le mod : le client importe les paquets `@senechal/character`,
`@senechal/rules-5e` et `@senechal/srd-data` par des alias (comme `@planarally/mod-api`). Ils ne sont chargés que par
la page téléphone (morceau séparé du build). Les modifications passent par `DataBlock.Save` et suivent `DataBlock.Saved`.

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `client/vite.config.ts`, `client/tsconfig.json` | Alias `@senechal/*` vers `mods/packages/*/src`, `resolveJsonModule` | Garder nos lignes |

### Lot 4 — demandes de jets du combat sur la page téléphone

La page téléphone lit aussi le DataBlock de salle `combat` du mod `senechal.sheet` : les jets que le MJ demande au token
choisi (sauvegarde, concentration, jet contre la mort, attaque ou dégâts) s'affichent en haut de la fiche et se lancent
en un clic. La réponse est fusionnée dans le DataBlock et réécrite si l'écriture d'un autre client l'a effacée. Seuls
nos fichiers `client/src/senechal/phone/*` changent ; aucun fichier d'origine n'est touché.

### Lot 5 — boutons des mods dans le menu de gauche (C9)

L'API des mods ne proposait que des entrées de menus contextuels et des fenêtres : rien pour ouvrir un outil sans
cliquer sur un token. `ui.menu.registerButton({ id, title, action, dmOnly })` ajoute un bouton dans le menu de gauche
(identifiant DOM `menu-mod-<id>`), retiré quand le mod est déchargé.

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `mod-api/src/index.ts` | Type `MenuButton` et `ui.menu.registerButton` | Garder nos lignes |
| `client/src/mods/hostApi.ts` | Branche `ui.menu` vers `client/src/senechal/menu/state.ts` | Garder nos lignes |
| `client/src/game/ui/menu/MenuBar.vue` | Affiche les boutons des mods avant les outils du MJ | Garder notre bloc |

### Lot 5 — menu contextuel toujours visible en entier (C10)

Quand un menu contextuel dépassait le bas de la fenêtre, PlanarAlly le remontait de toute sa hauteur : un menu long
(celui d'un token pour le MJ, avec les entrées des mods) sortait alors par le haut et ses premières entrées n'étaient
plus cliquables. Le menu ne remonte plus que du dépassement, sans passer au-dessus du haut de la fenêtre.

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `client/src/core/components/contextMenu/ContextMenu.vue` | Calcul de `deltaTop` | Garder notre ligne |

### Personnage créé par le joueur (C11)

La fiche est attachée à un token : sans token donné par le MJ, un joueur ne pouvait rien créer. Le bouton « Mon personnage » du mod
`senechal.sheet` (joueurs seulement) appelle `ui.characters.getOwn()` : le serveur renvoie le personnage du joueur, ou crée un
personnage de PlanarAlly sans calque (« pas encore sur la carte »). Un seul par joueur et par campagne (table `senechal_player_character`) ;
un token du MJ qui a déjà une fiche est repris. Le joueur ou le MJ le glisse ensuite depuis la liste « Personnages ».
Le token porte le nom du joueur, puis celui de la fiche une fois créée. Le MJ peut changer son image avec l'onglet des variantes.
Code : `server/src/senechal/characters.py`, `server/src/api/socket/senechal/character.py`, `client/src/senechal/characters/`.

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `mod-api/src/index.ts` | `MenuButton.playerOnly` et `ui.characters.getOwn` | Garder nos lignes |
| `client/src/mods/hostApi.ts` | Branche `getOwn` | Garder notre ligne |
| `client/src/game/ui/menu/MenuBar.vue` | Boutons réservés aux joueurs | Garder notre condition |
| `client/src/game/ui/menu/Characters.vue` | Un joueur peut glisser son personnage non posé ; « Supprimer » est réservé au MJ | Garder `canDrag` et le `return` avant la suppression |
| `server/src/api/socket/character.py` | `Character.Remove` réservé au MJ (la fiche serait perdue) | Garder notre condition |
| `server/src/api/socket/shape/__init__.py` | `Shapes.Location.Move` accepte un joueur qui pose son personnage sur sa carte | Garder nos deux conditions |

### Lot 6 — textes de PlanarAlly en français (C12)

Deux sortes de textes restaient en anglais. Les 242 clés que le `fr.json` de PlanarAlly ne traduit pas sont traduites
dans `client/src/senechal/locales/fr.json` (fusionné par-dessus au démarrage) : `client/src/locales/fr.json` reste
celui de PlanarAlly. Les textes écrits en dur dans les composants (tableau de bord, administration, mods, notes, outils…)
passent par `t("senechal.core.<composant>.<texte>")`, avec leur traduction dans le même fichier Sénéchal ; en l'absence
de traduction anglaise, vue-i18n se replie sur le français. Les toasts sont montés hors de l'application : ils utilisent
`i18n.global.t`. Les messages d'erreur internes (vision, transformations, opérations) restent en anglais.

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| Sous `client/src/` : `admin/AdminNav.vue`, `admin/Campaigns.vue`, `admin/Overview.vue`, `admin/Users.vue`, `assets/ui/AssetListCore.vue`, `assets/ui/AssetSearchCore.vue`, `assets/ui/AssetShare.vue`, `auth/Login.vue`, `core/components/modals/AssetPicker.vue`, `core/components/modals/SelectionBox.vue`, `dashboard/Assets.vue`, `dashboard/Dashboard.vue`, `dashboard/Settings.vue`, `dashboard/games/CreateGame.vue`, `dashboard/games/CreateSwitcher.vue`, `dashboard/games/ExportGame.vue`, `dashboard/games/GameList.vue`, `dashboard/games/ImportGame.vue`, `dashboard/socket.ts`, `game/api/events/logic.ts`, `game/api/events/mods.ts`, `game/tools/variants/select/index.ts`, `game/ui/Chat.vue`, `game/ui/Floors.vue`, `game/ui/TrackerInput.vue`, `game/ui/assets/AssetList.vue`, `game/ui/initiative/Initiative.vue`, `game/ui/menu/LocationBar.vue`, `game/ui/notes/NoteCreate.vue`, `game/ui/notes/NoteEdit.vue`, `game/ui/notes/NoteFilter.vue`, `game/ui/notes/NoteList.vue`, `game/ui/notes/NoteTagAdd.vue`, `game/ui/settings/ModSettings.vue`, `game/ui/settings/dm/AdminSettings.vue`, `game/ui/settings/floor/PatternSettings.vue`, `game/ui/settings/shape/DataSettingsLeaf.vue`, `game/ui/settings/shape/ExtraSettings.vue`, `game/ui/settings/shape/GroupSettings.vue`, `game/ui/settings/shape/VariantSettings.vue`, `game/ui/toasts/LogicRequestHandlerToast.vue`, `game/ui/tools/DrawTool.vue`, `game/ui/tools/MapTool.vue`, `game/ui/tools/NoteTool.vue`, `game/ui/tools/SpellTool.vue`, `game/ui/tools/dice/DiceMacros.vue` | Textes remplacés par `t("senechal.core.…")` (et `useI18n` ajouté si besoin) | Garder la version de PlanarAlly, puis remettre nos `t(…)` ; si PlanarAlly a traduit le texte entre-temps, préférer sa clé |

### Identité de Sénéchal : thème sombre, blason, derniers textes (C13)

**Couleurs.** PlanarAlly écrit ses couleurs en dur dans une centaine de composants. Le greffon PostCSS `client/theme/sombre.ts` les
convertit à la construction, selon leur rôle (fond, texte, bordure) : les fichiers d'origine ne sont pas modifiés. Il sert aussi au
mod `senechal.sheet`. Une nouvelle couleur vive de PlanarAlly se règle dans sa table `BRAND` ; les couleurs données par du
code (attribut `style`, `v-bind`, variables CSS) se corrigent dans `client/src/senechal/theme/theme.css`. La table de jeu
reste claire, car le quadrillage est noir par défaut. Les fichiers `*.clair.css` ne sont pas convertis :
la fiche de personnage du mod (`mods/sheet/src/sheet.clair.css`) garde l'aspect papier de la feuille officielle.

**Blason.** `server/static/img/senechal/blason.svg` (écu et clé) et `fond.svg` remplacent le logo et l'image de fond ; le blason
sert aussi d'icône d'onglet et d'écran de chargement. La mention « basé sur PlanarAlly » reste dans le menu de la partie.

**Textes.** Dernières chaînes en anglais traduites, côté client (`senechal.core.*`) et côté serveur (messages d'erreur, e-mail
de mot de passe oublié, suivi des exports et imports). Les messages HTTP passent par `text=` et non `reason=`, qui n'accepte pas les accents.
Une nouvelle campagne commence dans le lieu « Départ », à l'étage « Rez-de-chaussée ».

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `client/vite.config.ts`, `client/src/main.ts` | Greffon `darkTheme` ; import de `theme.css` | Garder nos lignes |
| `client/index.html` | Langue, titre et icône | Garder notre version |
| `client/src/auth/Login.vue`, `client/src/dashboard/Dashboard.vue` | Blason et fond ; liens vers la documentation et le Discord de PlanarAlly retirés | Garder nos images |
| `client/src/game/ui/UI.vue` | Bloc du logo remplacé ; annonce des versions de PlanarAlly retirée | Garder notre bloc |
| `client/src/App.vue` | Écran de chargement : blason au lieu de la vidéo | Garder notre image |
| `server/favicon.ico`, `server/static/favicon.ico`, `server/static/favicon.png`, `server/static/img/dice.svg`, `edit.svg`, `floors/dm.svg` (« MJ »), `assetmanager/*` | Images redessinées ou recolorées | Garder nos images |
| Sous `client/src/` : `admin/Campaigns.vue`, `admin/Overview.vue`, `admin/Users.vue`, `assets/index.ts`, `assets/ui/AssetContext.vue`, `assets/ui/AssetListCore.vue`, `assets/ui/AssetShare.vue`, `dashboard/games/CreateSwitcher.vue`, `dashboard/games/GameList.vue`, `dashboard/games/ImportGame.vue`, `game/systems/auras/utils.ts`, `game/systems/logic/tp/index.ts`, `game/systems/notes/events.ts`, `game/systems/properties/state.ts`, `game/systems/trackers/utils.ts`, `game/tools/variants/draw/index.ts`, `game/tools/variants/light.ts`, `game/tools/variants/map.ts`, `game/ui/DebugInfo.vue`, `game/ui/Floors.vue`, `game/ui/TrackerInput.vue`, `game/ui/assets/AssetList.vue`, `game/ui/menu/LocationBar.vue`, `game/ui/notes/NoteCreate.vue`, `game/ui/notes/NoteEdit.vue`, `game/ui/notes/NoteFilter.vue`, `game/ui/notes/NoteList.vue`, `game/ui/notes/NoteTagAdd.vue`, `game/ui/notes/noteFilters.ts`, `game/ui/settings/ModSettings.vue`, `game/ui/settings/dm/AdminSettings.vue`, `game/ui/settings/shape/GroupSettings.vue`, `game/ui/settings/shape/LogicPermissions.vue`, `game/ui/settings/shape/LogicSettings.vue`, `game/ui/settings/shape/VariantSettings.vue`, `mods/requirements.ts` | Textes remplacés par `t("senechal.core.…")` | Comme pour C12 |
| `client/test/mods/requirements.test.ts` | Messages attendus en français | Garder nos messages |
| Sous `server/` : `src/api/common/rooms/create.py`, `src/api/http/auth.py`, `src/api/http/mods.py`, `src/api/http/rooms.py`, `src/api/models/mods.py`, `src/api/socket/asset_manager/share.py`, `src/api/socket/location.py`, `src/db/models/character.py`, `src/export/campaign.py`, `src/transform/to_api/shape.py` | Messages en français | Reprendre la version de PlanarAlly, puis remettre nos textes |

## Plusieurs administrateurs

`admin_user` (section `[general]` de `config.toml`) accepte un nom ou une liste de noms. Tous ont les mêmes droits ; ils peuvent créer des comptes même quand `allow_signups = false`.

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `server/src/config/types.py` | `admin_user` accepte une liste ; méthode `GeneralConfig.is_admin` | Garder notre version |
| `server/src/api/socket/admin/__init__.py`, `server/src/api/socket/dashboard/__init__.py` | Contrôle par `is_admin` au lieu d'une comparaison directe | Garder l'appel à `is_admin` |

## Import de cartes

Le MJ importe une carte depuis le menu « Importer une carte », ou en déposant le fichier sur la partie : Universal VTT (`.dd2vtt`, `.uvtt`, `.df2vtt`)
ou scène Foundry (`.json`). La carte va dans un nouveau lieu ou dans le lieu actuel, à la taille de la grille, avec ses murs, ses portes (ouvertes et fermées d'un clic par le MJ) et ses lumières.
L'image d'une scène Foundry est demandée quand le fichier n'en contient que le chemin. Limites : seul le niveau de départ d'une scène Foundry à plusieurs niveaux est importé ;
les murs à sens unique bloquent des deux côtés ; l'alignement des grilles hexagonales est à vérifier ; dessins, tokens, notes et sons sont ignorés.
La taille en cases, lue dans le fichier, est modifiable dans la fenêtre d'import : murs, portes et lumières suivent.
L'import est côté client (`client/src/senechal/maps/`). L'envoi de fichiers `.dd2vtt` par le gestionnaire de ressources de PlanarAlly reste possible : l'image est alors posée seule, à la taille en cases
du fichier (et non plus selon ses pixels et le zoom), comme les images du dossier « Cartes importées », dont le nom contient cette taille ; murs et lumières s'ajoutent depuis les propriétés de la forme, onglet « Extra ».
Une carte déjà posée se redimensionne avec l'outil « Carte » (mode construction, calque « map »), qui ne déplace que l'image : la redimensionner avant d'ajouter ses murs.

| Fichier d'origine | Modification | En cas de conflit lors d'une fusion |
|---|---|---|
| `client/src/game/Game.vue` | Monte `MapImport` | Garder nos lignes |
| `client/src/game/ui/menu/MenuBar.vue` | Entrée « Importer une carte » (MJ) | Garder nos lignes |
| `client/src/game/dropAsset.ts` | Un fichier de carte déposé par le MJ ouvre l'import ; une ressource `.dd2vtt` est posée à sa taille en cases | Garder les appels à `importDroppedMap` et `getMapCells` |
| `server/src/api/socket/asset_manager/core.py` | `Asset.GetExtraData` répond même si la carte a été envoyée par un autre utilisateur ; une même image peut être envoyée seule et dans une carte (l'envoi échouait) | Garder le `.get(user_id)`, et `kind` dans les `defaults` de `handle_regular_file` |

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
