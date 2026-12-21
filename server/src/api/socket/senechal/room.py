"""Réglages de campagne ajoutés par Sénéchal, modifiables par le MJ."""

from .... import auth
from ....app import app, sio
from ....db.models.player_room import PlayerRoom
from ....logs import logger
from ....models.role import Role
from ....senechal.models import SenechalRoomSettings
from ....state.game import game_state
from ...helpers import _send_game
from ..constants import GAME_NS


@sio.on("Room.Features.ManualDice.Set", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def set_manual_dice_enabled(sid: str, is_enabled: bool):
    pr: PlayerRoom = game_state.get(sid)

    if pr.role != Role.DM:
        logger.warning(f"{pr.player.name} attempted to set the manual dice feature as a non DM.")
        return

    settings = SenechalRoomSettings.for_room(pr.room)
    settings.manual_dice = bool(is_enabled)
    settings.save()

    await _send_game("Room.Features.ManualDice.Set", settings.manual_dice, room=pr.room.get_path(), skip_sid=sid)
