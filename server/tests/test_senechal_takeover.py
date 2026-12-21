"""Tests de la prise de contrôle d'un joueur par le MJ (C3)."""

from datetime import timedelta

import pytest


def test_request_then_auto_grant_after_30_seconds(campagne):
    from src.senechal import takeover as tk

    room, dm, alice = campagne["mj"].room, campagne["users"]["mj"], campagne["users"]["alice"]
    takeover = tk.request(room, dm, alice)
    assert takeover.status == "pending"
    assert tk.active_on(room, alice) is None

    # Pas de réponse : rien avant 30 secondes, contrôle accordé ensuite (même joueur hors ligne)
    assert not tk.grant_if_due(takeover, takeover.requested_at + timedelta(seconds=29))
    assert tk.grant_if_due(takeover, takeover.requested_at + timedelta(seconds=30))
    assert takeover.status == "active"
    assert takeover.auto_granted
    assert tk.active_for(room, dm, alice.name) == takeover
    assert tk.active_on(room, alice) == takeover

    descriptions = [action.description for action in tk.journal(room, alice)]
    assert descriptions[-2].endswith("demande à jouer à votre place")
    assert descriptions[-1].startswith("Contrôle accordé automatiquement")


def test_only_one_open_takeover_per_player(campagne):
    from src.senechal import takeover as tk

    room, dm, alice = campagne["mj"].room, campagne["users"]["mj"], campagne["users"]["alice"]
    tk.request(room, dm, alice)
    with pytest.raises(tk.TakeoverError):
        tk.request(room, dm, alice)
    # Un autre joueur peut être contrôlé en même temps
    tk.request(room, dm, campagne["users"]["bruno"])


def test_accept_refuse_and_take_back(campagne):
    from src.senechal import takeover as tk

    room, dm, alice = campagne["mj"].room, campagne["users"]["mj"], campagne["users"]["alice"]
    refused = tk.request(room, dm, alice)
    tk.answer(refused, accept=False)
    assert refused.status == "refused"
    with pytest.raises(tk.TakeoverError):
        tk.answer(refused, accept=True)
    # Après un refus, le MJ peut redemander
    accepted = tk.request(room, dm, alice)
    tk.answer(accepted, accept=True)
    assert accepted.status == "active"
    assert not accepted.auto_granted

    # Le joueur reprend la main
    tk.end(accepted, "player")
    assert accepted.status == "ended"
    assert tk.active_on(room, alice) is None
    with pytest.raises(tk.TakeoverError):
        tk.end(accepted, "dm")
    assert tk.journal(room, alice)[-1].description == "Vous avez repris la main"


def test_dm_cancels_or_gives_back(campagne):
    from src.senechal import takeover as tk

    room, dm, alice = campagne["mj"].room, campagne["users"]["mj"], campagne["users"]["alice"]
    pending = tk.request(room, dm, alice)
    tk.end(pending, "dm")
    assert tk.journal(room, alice)[-1].description == "Le MJ a annulé sa demande"

    active = tk.request(room, dm, alice)
    tk.answer(active, accept=True)
    tk.end(active, "dm")
    assert tk.journal(room, alice)[-1].description == "Le MJ vous a rendu la main"


def test_current_grants_overdue_requests(campagne):
    from src.senechal import takeover as tk

    room, dm, alice = campagne["mj"].room, campagne["users"]["mj"], campagne["users"]["alice"]
    takeover = tk.request(room, dm, alice)
    # Le serveur a pu redémarrer pendant le délai : l'accord est donné à la première lecture
    [current] = tk.current(room, takeover.requested_at + timedelta(minutes=5))
    assert current.status == "active"
