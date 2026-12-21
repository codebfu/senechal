"""Tests du moteur de dés du serveur (C1) et des règles de visibilité des jets (C5)."""

import json
import re

import pytest

from src.senechal import dice as dx
from src.senechal.visibility import can_see


def test_parse_matches_planarally_segments():
    parts = dx.parse("4d6kh3 + 2 - 1d4mi2")
    assert [part["type"] for part in parts] == [
        dx.TYPE_DIE,
        dx.TYPE_OPERATOR,
        dx.TYPE_LITERAL,
        dx.TYPE_OPERATOR,
        dx.TYPE_DIE,
    ]
    assert parts[0] == {
        "amount": 4,
        "die": "d6",
        "input": "4d6kh3",
        "operator": "keep",
        "selector": "highest",
        "selectorValue": 3,
        "status": dx.STATUS_PENDING_ROLL,
        "type": dx.TYPE_DIE,
    }
    assert parts[4]["operator"] == "min" and parts[4]["selectorValue"] == 2


@pytest.mark.parametrize(
    ("expression", "message"),
    [
        ("", "Rien à lancer"),
        ("1d20 +", "n'est pas compris"),
        ("1d20 2", "reliés par + ou -"),
        ("1d0", "au moins une face"),
        ("1d20ro1", "relances"),
        ("1d6e6", "relances"),
        ("1d20r1", "n'est pas compris"),
        ("300d6", "Nombre de dés trop grand"),
        ("150d6 + 150d6", "Trop de dés"),
        ("1d100000", "Nombre de faces trop grand"),
        ("1" * 600, "Expression trop longue"),
    ],
)
def test_invalid_expressions(expression, message):
    with pytest.raises(dx.DiceError, match=re.escape(message)):
        dx.roll(expression)


def test_server_roll_stays_in_range():
    for _ in range(200):
        result = dx.roll("2d20 + 3")
        values = [die["roll"] for die in result["parts"][0]["output"]]
        assert all(1 <= value <= 20 for value in values)
        assert int(result["result"]) == sum(values) + 3


def test_d100_includes_100():
    seen = {dx.roll("1d100")["parts"][0]["output"][0]["roll"] for _ in range(3000)}
    assert min(seen) >= 1 and max(seen) <= 100


def test_manual_keep_highest():
    result = dx.roll("2d20kh1 + 5", manual=[[7, 18]])
    die = result["parts"][0]
    assert die["output"] == [{"roll": 7}, {"roll": 18, "status": "kept"}]
    assert die["longResult"] == "7,*18*"
    assert die["shortResult"] == "18"
    assert result["result"] == "23"
    # Le résultat est sérialisable tel quel pour le client
    assert json.loads(json.dumps(result)) == result


def test_manual_drop_lowest_and_ties():
    result = dx.roll("4d6pl1", manual=[[3, 1, 6, 1]])
    statuses = [die.get("status") for die in result["parts"][0]["output"]]
    # À égalité, seul le premier dé lancé est écarté
    assert statuses == [None, "dropped", None, None]
    assert result["result"] == "10"
    assert result["parts"][0]["longResult"] == "3,~1~,6,1"


def test_manual_minimum_override():
    result = dx.roll("2d8mi3 - 1", manual=[[1, 6]])
    assert result["parts"][0]["output"] == [{"roll": 1, "status": "overridden"}, {"roll": 3}, {"roll": 6}]
    assert result["result"] == "8"


@pytest.mark.parametrize(
    ("manual", "message"),
    [
        ([[4]], "valeurs de 2 groupe(s) de dés, 1 reçu"),
        ([[4], [2], [1]], "valeurs de 2 groupe(s) de dés, 3 reçu"),
        ([[4, 5], [2]], "1d20 : 1 valeur"),
        ([[21], [2]], "n'est pas une face"),
        ([[0], [2]], "n'est pas une face"),
    ],
)
def test_manual_values_are_checked(manual, message):
    with pytest.raises(dx.DiceError, match=re.escape(message)):
        dx.roll("1d20 + 1d4", manual=manual)


def _sees(viewer, *, viewer_is_dm=False, rolled_by="alice", player="alice", by_dm=False, share_with, targets=()):
    return can_see(
        viewer=viewer,
        viewer_is_dm=viewer_is_dm,
        rolled_by=rolled_by,
        player=player,
        by_dm=by_dm,
        share_with=share_with,
        targets=list(targets),
    )


def test_visibility_rules():
    # Public
    assert _sees("bob", share_with="all")
    # Pour le MJ seulement
    assert _sees("mj", viewer_is_dm=True, share_with="dm")
    assert not _sees("bob", share_with="dm")
    # Pour soi : le MJ le voit quand même, pas les autres joueurs
    assert _sees("alice", share_with="none")
    assert _sees("mj", viewer_is_dm=True, share_with="none")
    assert not _sees("bob", share_with="none")
    # Un jet « pour soi » du MJ reste privé
    assert not _sees("mj2", viewer_is_dm=True, rolled_by="mj", player="mj", by_dm=True, share_with="none")
    # Joueurs précis
    assert _sees("bob", share_with="players", targets=["bob", "carol"])
    assert not _sees("dave", share_with="players", targets=["bob", "carol"])
    assert _sees("mj", viewer_is_dm=True, share_with="players", targets=["bob"])
    # Jet du MJ pour un joueur : le joueur le voit toujours
    assert _sees("alice", rolled_by="mj", player="alice", by_dm=True, share_with="none")


def test_roll_request_fields_are_bounded():
    from pydantic import ValidationError

    from src.api.models.dice.roll import DiceRollRequest

    DiceRollRequest(expression="1d20", input="x" * 500, shareWith="players", targets=["bruno"] * 50)
    with pytest.raises(ValidationError):
        DiceRollRequest(expression="1d20", input="x" * 501, shareWith="all")
    with pytest.raises(ValidationError):
        DiceRollRequest(expression="1d20", shareWith="players", targets=["bruno"] * 51)
    with pytest.raises(ValidationError):
        DiceRollRequest(expression="1d20", shareWith="players", targets=["x" * 201])
    with pytest.raises(ValidationError):
        DiceRollRequest(expression="1d20", shareWith="everyone")
