"""Page téléphone (C6) : ce dont le téléphone a besoin, sans charger la carte (pas de `Location.Load`)."""

from typing import Any

from .... import auth
from ....app import app, sio
from ....db.models.player_room import PlayerRoom
from ....models.role import Role
from ....senechal.phone import owned_tokens
from ....senechal.schemas import PhoneInfo, PhoneToken
from ....state.game import game_state
from ..constants import GAME_NS


@sio.on("Senechal.Phone.Info", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def get_phone_info(sid: str, _data: Any = None):
    pr: PlayerRoom = game_state.get(sid)
    tokens = [
        PhoneToken(
            uuid=shape.uuid, name=shape.name or "", location=shape.layer.floor.location.name if shape.layer else ""
        )
        for shape in owned_tokens(pr.room, pr.player)
    ]
    return PhoneInfo(
        room=pr.room.name, diceEnabled=pr.room.enable_dice, isDm=pr.role == Role.DM, tokens=tokens
    ).model_dump()
