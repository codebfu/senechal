# Sénéchal — guide du MJ

Ce guide complète le guide du joueur (`docs/guide-joueur.md`). La liste de contrôle des outils du MJ est dans
`docs/outils-mj.md`, l'installation et l'exploitation du serveur dans `deploy/README.md`.

## Comptes et campagne

1. **Comptes** : les inscriptions sont fermées. En administrateur, tableau de bord → « ADMINISTRATION » →
   « Utilisateurs » → « Ajouter un utilisateur » : le mot de passe provisoire s'affiche et est copié dans le
   presse-papiers ; transmettez-le au joueur, qui le change à sa première connexion. « Réinitialiser le mot de
   passe » sert en cas d'oubli.
2. **Campagne** : tableau de bord → « NOUVELLE CAMPAGNE + ».
3. **Mods** : dans la partie, « Paramètres MJ » → « Mods » → envoyer les paquets `senechal.srd-2024-*.pam`
   (compendium du SRD en français) et `senechal.sheet-*.pam` (fiches, combat, outils du MJ), puis les cocher.
4. **Invitation** : « Paramètres MJ » → « Joueurs » : copiez l'URL d'invitation et envoyez-la sur Discord.
   « Rafraîchir le code d'invitation » génère un nouveau lien.
5. **Jets manuels** : « Paramètres MJ » → « Fonctionnalités » → « Jets manuels (vrais dés) » pour les autoriser ou non.

## Préparer

- **Cartes** : menu → « Importer une carte » (ou déposer le fichier sur la partie) : Universal VTT (`.dd2vtt`,
  `.uvtt`, `.df2vtt`) ou scène Foundry (`.json`), avec murs, portes et lumières, à la taille de la grille.
- **Jetons** : glissez une image depuis votre ordinateur directement sur la carte, ou envoyez-la dans « Ressources »
  (menu de gauche) puis glissez-la de la fenêtre vers la carte.
- **Personnages** : chaque joueur crée le sien (« Mon personnage »). Vous, menu → « Nouveau personnage » : la création
  guidée s'ouvre, le personnage apparaît dans « Personnages » (visible de vous seul) et se pose sur la carte en le
  glissant depuis cette liste. Un jeton déjà posé devient un personnage par clic droit → « Créer un personnage », sa
  fiche par clic droit → « Fiche de personnage ». Puis clic droit → « Ajouter au groupe » pour qu'il apparaisse dans
  les outils.
- **Monstres** : clic droit sur un token → « Lier à une créature du SRD… » (ou du contenu maison) : CA, PV moyens,
  sauvegardes, défenses et actions sont repris. « Compagnon du joueur… » donne la créature à son propriétaire.
- **Outils** (menu de gauche) : « Écran du MJ », « Contenu maison », « Rencontres », « Tables aléatoires », « Groupe »,
  et pour tous « Journal », « Documents », « Ambiance ». Le détail est dans `docs/outils-mj.md`.

## Pendant la séance

- **Combat** : ajoutez les tokens à l'initiative (clic droit), puis clic droit → « Panneau de combat » (il s'ouvre aussi
  au début du combat). « Lancer l'initiative » lance pour les créatures et demande leur jet aux joueurs.
  Choisissez l'acteur, cochez les cibles : attaques et sorts touchent ou non selon la CA, les dégâts s'appliquent en
  un clic (résistances comprises) ; les sauvegardes se demandent avec leurs dégâts et un état en cas d'échec.
  Concentration, jets contre la mort au début du tour, fin des durées : le panneau s'en charge et le note au journal.
  « Lancer à sa place » sert pour un joueur absent.
- **Joueur absent** : menu « Prise de contrôle » → jouer à sa place (accord du joueur, ou automatique au bout de
  30 secondes) ou « voir comme » lui.
- **Noms** : les propriétés d'un token permettent de révéler son nom ou de l'imposer (« Nom imposé »).
- **Dés** : l'outil de dés propose « Lancer pour » un joueur contrôlé ; un jet « Moi seul » du MJ reste secret.

## Après la séance

- « Groupe » : PX (répartis ou non), pièces et objets pour les personnages cochés.
- « Journal » : compte rendu de séance, quêtes mises à jour, prochaine séance.
- « Écran du MJ » → « Sauvegarde » : export JSON du contenu maison, du groupe, du journal, des tables, des rencontres,
  des documents, de l'ambiance et des fiches du groupe. Le serveur est de plus sauvegardé chaque nuit
  (`deploy/README.md`).
- L'export de campagne de PlanarAlly (tableau de bord → « EXPORTER ») ne contient pas les données propres à Sénéchal
  (historique des dés, réglage des jets manuels, noms imposés) : gardez aussi l'export de l'écran du MJ.
