"""Personnage du joueur (C11) : créé à la première demande, puis toujours le même."""

from typing import Any

from .... import auth
from ....app import app, sio
from ....db.models.player_room import PlayerRoom
from ....models.role import Role
from ....senechal.characters import new_character, own_character
from ....state.game import game_state
from ..character import send_character_access
from ..constants import GAME_NS


@sio.on("Senechal.Character.Own", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def get_own_character(sid: str, _data: Any = None) -> str | None:
    pr: PlayerRoom = game_state.get(sid)
    if pr.role != Role.PLAYER:
        return None
    shape, created = await own_character(pr)
    if created is not None:
        await send_character_access(created)
    return shape.uuid


@sio.on("Senechal.Character.New", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def create_new_character(sid: str, _data: Any = None) -> str | None:
    pr: PlayerRoom = game_state.get(sid)
    if pr.role != Role.DM:
        return None
    shape, character = await new_character(pr)
    await send_character_access(character)
    return shape.uuid
