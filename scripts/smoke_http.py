"""Test de fumée HTTP du serveur Sénéchal (PlanarAlly).

Enchaîne les appels qui touchent la base de données : inscription, connexion,
création d'une campagne, liste des campagnes et export. Ne dépend que de la
bibliothèque standard, pour pouvoir tourner partout (poste de dev, CI).

Usage : python scripts/smoke_http.py [URL_DE_BASE]
"""

import http.cookiejar
import json
import re
import sys
import time
import urllib.error
import urllib.request
import uuid

BASE_URL = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000").rstrip("/")

jar = http.cookiejar.CookieJar()
opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))


def call(method: str, path: str, payload: dict | None = None) -> tuple[int, bytes]:
    """Envoie une requête et renvoie (code HTTP, corps), sans lever d'exception sur les erreurs HTTP."""
    body = json.dumps(payload).encode() if payload is not None else None
    request = urllib.request.Request(BASE_URL + path, data=body, method=method)
    if body is not None:
        request.add_header("Content-Type", "application/json")
    try:
        with opener.open(request, timeout=30) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.read()


def check(label: str, condition: bool, detail: str = "") -> None:
    """Affiche le résultat d'une étape et arrête le script au premier échec."""
    print(f"[{'OK' if condition else 'ÉCHEC'}] {label}{f' — {detail}' if detail else ''}")
    if not condition:
        sys.exit(1)


def main() -> None:
    suffix = uuid.uuid4().hex[:8]
    username = f"fumee-{suffix}"
    password = f"Mdp-{uuid.uuid4().hex}"
    room_name = f"campagne-{suffix}"

    status, body = call("GET", "/")
    check("page d'accueil", status == 200, f"HTTP {status}")

    # La page peut répondre alors que le build du client a disparu : on vérifie aussi son script principal.
    script = re.search(r'src="([^"]+\.js)"', body.decode(errors="replace"))
    check("script du client référencé", script is not None)
    status, _ = call("GET", script.group(1))
    check("script du client servi", status == 200, f"{script.group(1)} — HTTP {status}")

    status, body = call("GET", "/api/version")
    check("version du serveur", status == 200, body.decode(errors="replace")[:80])

    status, body = call("POST", "/api/register", {"username": username, "password": password})
    check("inscription", status == 200, f"HTTP {status} {body[:80]!r}")

    status, _ = call("POST", "/api/logout")
    check("déconnexion", status == 200, f"HTTP {status}")

    status, body = call("POST", "/api/login", {"username": username, "password": password})
    check("connexion", status == 200, f"HTTP {status} {body[:80]!r}")

    status, body = call("GET", "/api/auth")
    authed = status == 200 and json.loads(body).get("auth") is True
    check("session authentifiée", authed, body.decode(errors="replace")[:80])

    status, body = call("POST", "/api/rooms", {"name": room_name, "logo": -1})
    check("création de campagne", status == 200, f"HTTP {status} {body[:80]!r}")

    status, body = call("GET", "/api/rooms")
    rooms = json.loads(body) if status == 200 else {}
    owned = [room.get("name") for room in rooms.get("owned", [])]
    check("liste des campagnes", room_name in owned, f"{len(owned)} campagne(s)")

    # L'export est asynchrone : le serveur répond 202 puis dépose un fichier .pac dans /static/temp.
    status, body = call("GET", f"/api/rooms/{username}/{room_name}/export")
    check("lancement de l'export", status == 202, f"HTTP {status}")

    export_path = f"/static/temp/{room_name}-{username}.pac"
    for _ in range(30):
        status, body = call("GET", export_path)
        if status == 200 and body:
            break
        time.sleep(1)
    check("fichier d'export", status == 200 and len(body) > 0, f"HTTP {status}, {len(body)} octets")

    print("Test de fumée réussi.")


if __name__ == "__main__":
    main()
