"""Limitation des tentatives de connexion (C8).

Après 5 échecs en 15 minutes, les connexions sont refusées pendant le reste de la fenêtre :
- depuis la même adresse IP (essais de mots de passe sur plusieurs comptes) ;
- pour le même compte (essais depuis plusieurs adresses).

Les compteurs sont en mémoire : ils repartent de zéro au redémarrage du serveur, ce qui suffit pour un seul processus.
"""

import ipaddress
import os
import time
from collections import deque
from collections.abc import Callable, Iterable

from aiohttp import web

MAX_FAILURES = 5
WINDOW_SECONDS = 15 * 60
# Au-delà, les entrées expirées sont purgées, puis les plus anciennes oubliées
MAX_KEYS = 10_000

# Mandataires dont on croit l'en-tête X-Forwarded-For : par défaut la boucle locale et les réseaux privés
# (Apache sur la même machine, passerelle du réseau Docker). Remplaçable par la variable d'environnement
# SENECHAL_TRUSTED_PROXIES (liste de réseaux séparés par des virgules).
DEFAULT_TRUSTED_PROXIES = "127.0.0.0/8,::1/128,10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,fc00::/7"


class FailureLimiter:
    def __init__(
        self,
        max_failures: int = MAX_FAILURES,
        window: float = WINDOW_SECONDS,
        clock: Callable[[], float] = time.monotonic,
        max_keys: int = MAX_KEYS,
    ):
        self.max_failures = max_failures
        self.window = window
        self.clock = clock
        self.max_keys = max_keys
        self._failures: dict[str, deque[float]] = {}

    def _recent(self, key: str, now: float) -> deque[float]:
        failures = self._failures.get(key)
        if failures is None:
            return deque()
        while failures and failures[0] <= now - self.window:
            failures.popleft()
        if not failures:
            del self._failures[key]
        return failures

    def retry_after(self, keys: Iterable[str]) -> float:
        """Secondes à attendre avant une nouvelle tentative (0 si elle est permise)."""
        now = self.clock()
        wait = 0.0
        for key in keys:
            failures = self._recent(key, now)
            if len(failures) >= self.max_failures:
                wait = max(wait, failures[0] + self.window - now)
        return wait

    def failure(self, keys: Iterable[str]) -> None:
        now = self.clock()
        for key in keys:
            failures = self._failures.get(key)
            if failures is None:
                self._purge(now)
                failures = self._failures[key] = deque(maxlen=self.max_failures)
            failures.append(now)

    def success(self, keys: Iterable[str]) -> None:
        for key in keys:
            self._failures.pop(key, None)

    def _purge(self, now: float) -> None:
        if len(self._failures) < self.max_keys:
            return
        for key in list(self._failures):
            self._recent(key, now)
        while len(self._failures) >= self.max_keys:
            del self._failures[next(iter(self._failures))]


login_limiter = FailureLimiter()


def ip_key(ip: str) -> str:
    return f"ip:{ip}"


def account_key(username: str) -> str:
    # Les noms d'utilisateur ne tiennent pas compte de la casse (User.by_name)
    return f"user:{username.lower()}"


def _parse_networks(value: str) -> list[ipaddress.IPv4Network | ipaddress.IPv6Network]:
    return [ipaddress.ip_network(part.strip(), strict=False) for part in value.split(",") if part.strip()]


TRUSTED_PROXIES = _parse_networks(os.environ.get("SENECHAL_TRUSTED_PROXIES", DEFAULT_TRUSTED_PROXIES))


def _is_trusted(address: str, trusted: list[ipaddress.IPv4Network | ipaddress.IPv6Network]) -> bool:
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return False
    return any(ip in network for network in trusted)


def client_ip(
    remote: str | None,
    forwarded_for: Iterable[str],
    trusted: list[ipaddress.IPv4Network | ipaddress.IPv6Network] = TRUSTED_PROXIES,
) -> str:
    """Adresse du client : la plus à droite de X-Forwarded-For qui n'est pas un mandataire de confiance.

    Apache ajoute l'adresse qu'il voit à la fin de l'en-tête ; ce qui précède vient du client et peut être inventé.
    L'en-tête n'est lu que si la connexion vient elle-même d'un mandataire de confiance.
    """
    address = remote or ""
    if not _is_trusted(address, trusted):
        return address
    hops = [hop.strip() for value in forwarded_for for hop in value.split(",") if hop.strip()]
    for hop in reversed(hops):
        address = hop
        if not _is_trusted(hop, trusted):
            break
    return address


def request_ip(request: web.Request) -> str:
    return client_ip(request.remote, request.headers.getall("X-Forwarded-For", []))
