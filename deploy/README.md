# Déploiement de Sénéchal

Sénéchal tourne en production dans un conteneur Docker qui n'écoute que sur `127.0.0.1`.
Apache sert le site en HTTPS (certificat Let's Encrypt obtenu par validation DNS Cloudflare) et relaie les requêtes, WebSocket compris, vers le conteneur.

| Élément | Valeur par défaut |
|---|---|
| Adresse publique | `https://senechal.codebfu.fr` |
| Code (clone Git) | `/opt/senechal` |
| Données (base SQLite, `config.toml`, images, mods) | `/var/lib/senechal/{data,assets,mods}`, propriétaire uid 9000 |
| Conteneur | `senechal`, port `127.0.0.1:8100`, journaux Docker limités à 3 × 50 Mo, cache de build plafonné à 3 Go |
| Hôte virtuel Apache | `/etc/apache2/sites-available/senechal.conf` |
| Identifiants initiaux de l'administrateur | `/root/senechal-admin.txt` (root seulement) |

## Fichiers

| Fichier | Rôle |
|---|---|
| `compose.yaml` | Construction de l'image et lancement du conteneur |
| `config.prod.toml` | Configuration initiale du serveur : inscriptions fermées, compte `admin` administrateur, pas d'envoi de statistiques |
| `apache/senechal.conf` | Redirection HTTP → HTTPS et proxy inverse vers le conteneur |
| `creer_admin.py` | Crée le compte administrateur dans la base (exécuté dans le conteneur) |
| `installer.sh` | Enchaîne toutes les étapes ; peut être relancé sans risque |
| `senechal-installation.service` | Service systemd qui lance `installer.sh` en tâche de fond |

## Prérequis sur le serveur

- Docker avec le greffon Compose, Git, curl ;
- Apache 2.4.47 ou plus récent, avec les modules `ssl`, `headers`, `rewrite`, `proxy`, `proxy_http` ;
- certbot et son greffon `dns-cloudflare`, avec le fichier d'identifiants Cloudflare `/root/.config/cloudflare.ini` ;
- un enregistrement DNS `A` du domaine vers l'adresse du serveur, **sans** le proxy Cloudflare (le WebSocket et le certificat sont gérés par Apache).

Les valeurs par défaut se changent par variables d'environnement : `SENECHAL_DOMAINE`, `SENECHAL_PORT`, `SENECHAL_DONNEES`, `SENECHAL_ADMIN`, `SENECHAL_IDENTIFIANTS`, `SENECHAL_CLOUDFLARE_INI`.

## Première installation

En root sur le serveur :

```sh
git clone https://github.com/codebfu/senechal.git /opt/senechal
bash /opt/senechal/deploy/installer.sh
```

Le script :

1. crée les dossiers de données et y installe `config.prod.toml` comme `data/config.toml` ;
2. installe le service `senechal-installation` (voir « Mise à jour ») ;
3. construit l'image et démarre le conteneur ;
4. crée le compte `admin` avec un mot de passe aléatoire, écrit dans `/root/senechal-admin.txt` (jamais affiché) ;
5. obtient le certificat avec certbot (validation DNS, environ deux minutes) ;
6. installe l'hôte virtuel Apache, vérifie la configuration (`apache2ctl configtest`) puis recharge Apache ; si la configuration est invalide, il annule sa modification ;
7. vérifie que `https://<domaine>/api/version` répond.

## Après l'installation

1. Lire le mot de passe initial : `sudo cat /root/senechal-admin.txt`.
2. Se connecter en `admin`, puis changer le mot de passe dans les paramètres du compte.
3. Créer les comptes des joueurs et du MJ depuis `https://senechal.codebfu.fr/admin/users` (« Add User ») : l'interface affiche un mot de passe aléatoire à transmettre à chacun, qui le change ensuite dans ses paramètres.
4. Une fois `/root/senechal-admin.txt` inutile, le supprimer.

Pour avoir plusieurs administrateurs, donner une liste de comptes dans `/var/lib/senechal/data/config.toml` (relu à chaud, les noms respectent la casse) :

```toml
admin_user = ["admin", "autre"]
```

Les inscriptions libres restent fermées (`allow_signups = false`). Pour réinitialiser un mot de passe : bouton « Reset » de la page d'administration, ou en ligne de commande :

```sh
docker exec -it senechal uv run planarally.py reset <utilisateur>
```

## Installer les mods Sénéchal

En production, les mods ne sont pas lus depuis le dépôt : chacun s'installe sous forme de paquet `.pam`.

1. Sur un poste de développement : `cd mods && npm ci && npm run build`, puis `python scripts/paquets_mods.py`
   (les paquets sont écrits dans `.cache/pam/`).
2. Dans la partie, en MJ : « Paramètres MJ » → « Mods » → choisir le fichier `.pam`, l'envoyer, puis cocher le mod
   pour l'activer dans la campagne.

`senechal.srd-2024` ajoute le compendium du SRD 5.2.1 en français (menu « Compendium ») ; `senechal.sheet` ajoute la
fiche de personnage (« Mon personnage » dans le menu du joueur, ou clic droit sur un token → « Fiche de personnage »), utilisée aussi par la page téléphone, et le
combat : clic droit → « Lier à une créature du SRD… » pour les monstres, « Panneau de combat » pour le MJ (il s'ouvre
aussi au début du combat) ; les jets demandés aux joueurs s'affichent sur leur ordinateur et leur téléphone. Il ajoute
aussi les outils du MJ dans le menu de gauche (écran, contenu maison, rencontres, tables, groupe, journal, documents,
ambiance), décrits dans `docs/outils-mj.md`. `senechal.bonjour` ne sert
qu'aux tests : inutile de l'installer.

## Mise à jour

```sh
git -C /opt/senechal pull --ff-only && bash /opt/senechal/deploy/installer.sh
```

La construction de l'image prend quelques minutes. Si la session distante risque d'être coupée, lancer plutôt l'installation en tâche de fond :

```sh
git -C /opt/senechal pull --ff-only && systemctl start --no-block senechal-installation && journalctl -fu senechal-installation
```

Le `config.toml` du serveur n'est jamais écrasé : une nouvelle option de `config.prod.toml` se reporte à la main dans `/var/lib/senechal/data/config.toml` (le serveur le relit à chaud).

## Exploitation

| Besoin | Commande |
|---|---|
| Journaux du serveur | `docker logs --tail 100 senechal` |
| Redémarrer | `docker restart senechal` |
| Arrêter | `docker compose -f /opt/senechal/deploy/compose.yaml down` |
| Journaux Apache | `/var/log/apache2/senechal-{access,error}.log` |
| Lister les comptes | `docker exec senechal uv run planarally.py list user` |

## Sauvegarde

Tout l'état du serveur est dans `/var/lib/senechal` : la base `data/planar.sqlite`, la configuration, les images et
les mods installés. `installer.sh` installe une sauvegarde automatique : le minuteur `senechal-sauvegarde.timer` lance
`deploy/sauvegarde.sh` chaque nuit vers 4 h 30 (ou au démarrage si le serveur était éteint à cette heure-là).

- La base est copiée à chaud (API de sauvegarde de SQLite) et vérifiée (`PRAGMA integrity_check`) : les joueurs
  peuvent rester connectés.
- Archive `senechal-AAAA-MM-JJ_HHMMSS.tar.zst` (base, `config.toml`, images, mods) dans
  `/var/backups/senechal/quotidiennes`, lisible par root seulement ; celle du dimanche est aussi gardée dans
  `hebdomadaires`. On garde les 7 dernières quotidiennes et les 4 dernières hebdomadaires.
- Les sauvegardes restent sur dedi02 : elles protègent d'une erreur de manipulation ou d'une mise à jour ratée,
  pas d'une perte du serveur.

| Besoin | Commande (en root) |
|---|---|
| Sauvegarder tout de suite | `systemctl start senechal-sauvegarde` (ou `bash /opt/senechal/deploy/sauvegarde.sh`) |
| Résultat de la dernière sauvegarde | `journalctl -u senechal-sauvegarde -n 20` |
| Prochaine sauvegarde | `systemctl list-timers senechal-sauvegarde.timer` |
| Lister les sauvegardes | `ls -lh /var/backups/senechal/quotidiennes /var/backups/senechal/hebdomadaires` |
| Restaurer | `bash /opt/senechal/deploy/restaurer.sh /var/backups/senechal/quotidiennes/<archive>.tar.zst` |

`restaurer.sh` vérifie l'archive et la base avant de toucher à quoi que ce soit, garde les données actuelles dans
`/var/backups/senechal/avant-restauration-*.tar.zst`, arrête le conteneur quelques secondes, remet les données et
vérifie que le serveur répond. Ces copies de sécurité ne sont pas supprimées automatiquement.

## Protection des connexions

Le serveur refuse les connexions après 5 échecs en 15 minutes, depuis une même adresse ou pour un même compte (C8).
En plus, `installer.sh` installe un jail fail2ban `senechal` : 10 échecs de connexion en une heure (réponses 401 ou
429 à `POST /api/login` dans `/var/log/apache2/senechal-access.log`) bannissent l'adresse au pare-feu pendant 6 heures.
SSH est protégé par le jail `sshd` déjà actif sur dedi02.

| Besoin | Commande (en root) |
|---|---|
| État du jail | `fail2ban-client status senechal` |
| Débannir une adresse | `fail2ban-client set senechal unbanip <adresse>` |
| Tester le filtre | `fail2ban-regex /opt/senechal/deploy/fail2ban/exemple-access.log /etc/fail2ban/filter.d/senechal.conf` (2 lignes reconnues sur 4) |
