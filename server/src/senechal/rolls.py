"""Visibilité et format d'échange des jets enregistrés (C1, C5)."""

from ..api.models.dice.roll import DiceRollResult
from ..db.models.player_room import PlayerRoom
from ..models.role import Role
from .models import SenechalDiceRoll
from .visibility import can_see


def visible_to(record: SenechalDiceRoll, viewer: PlayerRoom) -> bool:
    return can_see(
        viewer=viewer.player.name,
        viewer_is_dm=viewer.role == Role.DM,
        rolled_by=record.rolled_by.name,
        player=record.player,
        by_dm=record.by_dm,
        share_with=record.share_with,
        targets=record.target_names,
    )


def to_api(record: SenechalDiceRoll) -> DiceRollResult:
    return DiceRollResult(
        id=record.id,
        player=record.player,
        roll=record.result,
        input=record.input,
        shareWith=record.share_with,  # type: ignore[arg-type]
        rolledBy=record.rolled_by.name,
        targets=record.target_names,
        manual=record.manual,
        timestamp=record.created_at.isoformat() + "Z",
    )
