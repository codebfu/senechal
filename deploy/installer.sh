#!/usr/bin/env bash
# Installe ou met à jour Sénéchal sur un serveur Debian/Ubuntu : Docker, Apache et Let's Encrypt (DNS Cloudflare).
# À lancer en root depuis le dépôt cloné, après un « git pull » (voir deploy/README.md).
# Chaque étape vérifie si elle a déjà été faite : on peut relancer le script autant de fois qu'on veut.
set -euo pipefail

DEPOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DOMAINE="${SENECHAL_DOMAINE:-senechal.codebfu.fr}"
ADMIN="${SENECHAL_ADMIN:-admin}"
IDENTIFIANTS="${SENECHAL_IDENTIFIANTS:-/root/senechal-admin.txt}"
CLOUDFLARE_INI="${SENECHAL_CLOUDFLARE_INI:-/root/.config/cloudflare.ini}"
VHOST=/etc/apache2/sites-available/senechal.conf
export SENECHAL_DONNEES="${SENECHAL_DONNEES:-/var/lib/senechal}"
export SENECHAL_PORT="${SENECHAL_PORT:-8100}"
SENECHAL_COMMIT="$(git -C "$DEPOT" rev-parse --short HEAD)"
export SENECHAL_COMMIT

etape() { printf '\n== %s\n' "$*"; }
echec() { printf 'ÉCHEC : %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || echec "à lancer en root"
echo "Sénéchal $SENECHAL_COMMIT -> https://$DOMAINE (conteneur sur 127.0.0.1:$SENECHAL_PORT)"

etape "Dossiers de données ($SENECHAL_DONNEES)"
install -d -m 755 "$SENECHAL_DONNEES"
install -d -m 750 -o 9000 -g 9000 "$SENECHAL_DONNEES/data" "$SENECHAL_DONNEES/assets" "$SENECHAL_DONNEES/mods"
if [ -f "$SENECHAL_DONNEES/data/config.toml" ]; then
    echo "config.toml déjà présent, conservé tel quel"
else
    sed -e "s#https://senechal\.codebfu\.fr#https://$DOMAINE#g" -e "s#^admin_user = .*#admin_user = \"$ADMIN\"#" \
        "$DEPOT/deploy/config.prod.toml" > "$SENECHAL_DONNEES/data/config.toml"
    chown 9000:9000 "$SENECHAL_DONNEES/data/config.toml"
    chmod 640 "$SENECHAL_DONNEES/data/config.toml"
    echo "config.toml de production installé"
fi

etape "Service systemd d'installation en tâche de fond"
service="$(mktemp)"
sed -e "s#/opt/senechal#$DEPOT#g" "$DEPOT/deploy/senechal-installation.service" > "$service"
if cmp -s "$service" /etc/systemd/system/senechal-installation.service; then
    echo "inchangé"
else
    install -m 644 "$service" /etc/systemd/system/senechal-installation.service
    systemctl daemon-reload
    echo "installé"
fi
rm -f "$service"

etape "Image Docker et conteneur"
if [ -z "$(docker ps -q --filter name='^senechal$')" ] && ss -Htln "sport = :$SENECHAL_PORT" | grep -q .; then
    echec "le port $SENECHAL_PORT est déjà utilisé par un autre service"
fi
docker compose -f "$DEPOT/deploy/compose.yaml" up -d --build
# L'ancienne image, devenue anonyme après la reconstruction, n'est plus utile ; le cache de build est plafonné.
docker image prune -f > /dev/null
docker builder prune -f --max-used-space 3GB > /dev/null

etape "Démarrage du serveur"
for _ in $(seq 90); do
    if curl -fsS "http://127.0.0.1:$SENECHAL_PORT/api/version" > /dev/null 2>&1; then break; fi
    sleep 2
done
curl -fsS "http://127.0.0.1:$SENECHAL_PORT/api/version" > /dev/null || echec "le serveur ne répond pas (docker logs senechal)"
echo "le serveur répond"

etape "Compte administrateur ($ADMIN)"
docker cp "$DEPOT/deploy/creer_admin.py" senechal:/tmp/creer_admin.py
mdp="$(head -c 18 /dev/urandom | base64 | tr '+/' '-_')"
resultat="$(printf '%s\n' "$mdp" | docker exec -i -w /planarally senechal /planarally/.venv/bin/python /tmp/creer_admin.py "$ADMIN" 2>&1 | tail -n 1)" || true
docker exec -u 0 senechal rm -f /tmp/creer_admin.py
case "$resultat" in
    SENECHAL_ADMIN=cree)
        (umask 077 && printf 'Sénéchal : https://%s\nUtilisateur : %s\nMot de passe initial : %s\n' "$DOMAINE" "$ADMIN" "$mdp" > "$IDENTIFIANTS")
        echo "compte créé, identifiants dans $IDENTIFIANTS (lisible par root seulement)"
        ;;
    SENECHAL_ADMIN=existe)
        echo "le compte existe déjà"
        ;;
    *)
        echec "création du compte : $resultat"
        ;;
esac
unset mdp

etape "Certificat Let's Encrypt ($DOMAINE)"
if [ -d "/etc/letsencrypt/live/$DOMAINE" ]; then
    echo "certificat déjà présent (renouvelé par certbot)"
else
    certbot certonly --non-interactive --dns-cloudflare --dns-cloudflare-credentials "$CLOUDFLARE_INI" \
        --dns-cloudflare-propagation-seconds 120 --key-type rsa --rsa-key-size 4096 -d "$DOMAINE"
fi

etape "Hôte virtuel Apache"
a2enmod -q ssl headers rewrite proxy proxy_http > /dev/null
nouveau="$(mktemp)"
sed -e "s/senechal\.codebfu\.fr/$DOMAINE/g" -e "s/127\.0\.0\.1:8100/127.0.0.1:$SENECHAL_PORT/g" \
    "$DEPOT/deploy/apache/senechal.conf" > "$nouveau"
if [ -f "$VHOST" ] && cmp -s "$nouveau" "$VHOST"; then
    rm -f "$nouveau"
    echo "hôte virtuel inchangé"
else
    precedent=""
    if [ -f "$VHOST" ]; then
        precedent="$(mktemp)"
        cp "$VHOST" "$precedent"
    fi
    install -m 644 "$nouveau" "$VHOST"
    rm -f "$nouveau"
    a2ensite -q senechal
    if apache2ctl configtest; then
        systemctl reload apache2
        echo "Apache rechargé"
        [ -z "$precedent" ] || rm -f "$precedent"
    else
        # On remet Apache dans l'état d'avant pour ne pas gêner les autres sites.
        if [ -n "$precedent" ]; then
            install -m 644 "$precedent" "$VHOST"
            rm -f "$precedent"
        else
            a2dissite -q senechal
            rm -f "$VHOST"
        fi
        echec "configuration Apache invalide, modification annulée"
    fi
fi

etape "Sauvegardes quotidiennes (systemd)"
for unite in senechal-sauvegarde.service senechal-sauvegarde.timer; do
    fichier="$(mktemp)"
    sed -e "s#/opt/senechal#$DEPOT#g" "$DEPOT/deploy/systemd/$unite" > "$fichier"
    if cmp -s "$fichier" "/etc/systemd/system/$unite"; then
        echo "$unite inchangé"
    else
        install -m 644 "$fichier" "/etc/systemd/system/$unite"
        echo "$unite installé"
    fi
    rm -f "$fichier"
done
systemctl daemon-reload
systemctl enable --now -q senechal-sauvegarde.timer
echo "prochaine sauvegarde : $(systemctl show -P NextElapseUSecRealtime senechal-sauvegarde.timer)"

etape "fail2ban (connexions à Sénéchal)"
if ! command -v fail2ban-client > /dev/null; then
    DEBIAN_FRONTEND=noninteractive apt-get install -y -q fail2ban > /dev/null
fi
change=0
for paire in "filtre-senechal.conf:/etc/fail2ban/filter.d/senechal.conf" "jail-senechal.local:/etc/fail2ban/jail.d/senechal.local"; do
    source_f="$DEPOT/deploy/fail2ban/${paire%%:*}"
    cible_f="${paire#*:}"
    if ! cmp -s "$source_f" "$cible_f"; then
        install -m 644 "$source_f" "$cible_f"
        change=1
    fi
done
touch /var/log/apache2/senechal-access.log
if [ "$change" = 1 ]; then
    if fail2ban-client -t > /dev/null; then
        systemctl reload-or-restart fail2ban
        echo "jail senechal installé"
    else
        rm -f /etc/fail2ban/filter.d/senechal.conf /etc/fail2ban/jail.d/senechal.local
        echec "configuration fail2ban invalide, jail senechal retiré"
    fi
else
    echo "jail senechal inchangé"
fi

etape "Vérification HTTPS"
for _ in $(seq 10); do
    if curl -fsS --resolve "$DOMAINE:443:127.0.0.1" "https://$DOMAINE/api/version" > /dev/null 2>&1; then break; fi
    sleep 1
done
curl -fsS --resolve "$DOMAINE:443:127.0.0.1" "https://$DOMAINE/api/version"
echo
echo "Sénéchal est en ligne : https://$DOMAINE"
