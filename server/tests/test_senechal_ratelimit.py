"""Tests de la limitation des tentatives de connexion (C8)."""

from src.senechal.ratelimit import FailureLimiter, _parse_networks, account_key, client_ip, ip_key


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def test_five_failures_block_for_the_rest_of_the_window():
    clock = Clock()
    limiter = FailureLimiter(clock=clock)
    keys = (ip_key("203.0.113.7"), account_key("Alice"))
    for _ in range(4):
        limiter.failure(keys)
        clock.now += 60
    assert limiter.retry_after(keys) == 0

    limiter.failure(keys)
    # Le premier échec date de 4 minutes : encore 11 minutes à attendre
    assert limiter.retry_after(keys) == 11 * 60
    clock.now += 11 * 60
    assert limiter.retry_after(keys) == 0


def test_ip_and_account_are_counted_separately():
    clock = Clock()
    limiter = FailureLimiter(clock=clock)
    # Même adresse, comptes différents : l'adresse est bloquée
    for name in ["alice", "bruno", "carla", "denis", "emma"]:
        limiter.failure((ip_key("203.0.113.7"), account_key(name)))
    assert limiter.retry_after((ip_key("203.0.113.7"), account_key("fanny"))) > 0
    assert limiter.retry_after((ip_key("198.51.100.1"), account_key("fanny"))) == 0
    # Même compte, adresses différentes : le compte est bloqué, quelle que soit la casse
    for i in range(5):
        limiter.failure((ip_key(f"198.51.100.{10 + i}"), account_key("Gaston")))
    assert limiter.retry_after((ip_key("198.51.100.99"), account_key("GASTON"))) > 0


def test_success_resets_the_account_only():
    clock = Clock()
    limiter = FailureLimiter(clock=clock)
    ip, account = ip_key("203.0.113.7"), account_key("alice")
    for _ in range(5):
        limiter.failure((ip, account))
    limiter.success((account,))
    assert limiter.retry_after((account,)) == 0
    assert limiter.retry_after((ip,)) > 0


def test_memory_is_bounded():
    clock = Clock()
    limiter = FailureLimiter(clock=clock, max_keys=100)
    for i in range(1000):
        limiter.failure((account_key(f"inconnu-{i}"),))
    assert len(limiter._failures) <= 100


TRUSTED = _parse_networks("127.0.0.0/8,::1/128,172.16.0.0/12")


def test_client_ip_without_proxy_ignores_forwarded_header():
    assert client_ip("203.0.113.7", ["198.51.100.1"], TRUSTED) == "203.0.113.7"


def test_client_ip_behind_trusted_proxy():
    # Apache ajoute l'adresse vue à droite ; la partie gauche vient du client et peut être inventée
    assert client_ip("172.18.0.1", ["203.0.113.7"], TRUSTED) == "203.0.113.7"
    assert client_ip("127.0.0.1", ["1.2.3.4, 203.0.113.7"], TRUSTED) == "203.0.113.7"
    assert client_ip("127.0.0.1", ["1.2.3.4", "203.0.113.7, 172.18.0.5"], TRUSTED) == "203.0.113.7"
    # Pas d'en-tête : l'adresse du mandataire
    assert client_ip("127.0.0.1", [], TRUSTED) == "127.0.0.1"
