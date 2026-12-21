"""Noms de tokens imposés par le MJ (C4)."""

from typing import Any

from .... import auth
from ....app import app, sio
from ....db.models.player_room import PlayerRoom
from ....logs import logger
from ....models.access import has_ownership
from ....models.role import Role
from ....senechal.models import SenechalShapeName
from ....state.game import game_state
from ...helpers import _send_game
from ...models.shape.options import ShapeSetBooleanValue
from ..constants import GAME_NS
from ..shape.utils import get_shape_or_none


@sio.on("Shape.Options.NameLocked.Set", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def set_name_locked(sid: str, raw_data: Any):
    data = ShapeSetBooleanValue(**raw_data)
    pr: PlayerRoom = game_state.get(sid)

    if pr.role != Role.DM:
        logger.warning(f"{pr.player.name} attempted to lock a shape name as a non DM.")
        return

    shape = get_shape_or_none(pr, data.shape, "NameLocked.Set")
    if shape is None:
        return

    if data.value:
        SenechalShapeName.get_or_create(shape=shape, defaults={"room": pr.room})
    else:
        SenechalShapeName.delete().where(SenechalShapeName.shape == shape).execute()

    # Seuls les propriétaires (et les MJ) savent qu'un nom est imposé
    for psid, ppr in game_state.get_t(room=pr.room):
        if psid != sid and has_ownership(shape, ppr, edit=True):
            await _send_game("Shape.Options.NameLocked.Set", data, room=psid)


@sio.on("Senechal.NameLocks.Get", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def get_name_locks(sid: str, _data: Any = None) -> list[str]:
    """Tokens de la campagne dont le nom est imposé, parmi ceux que le demandeur possède."""
    pr: PlayerRoom = game_state.get(sid)
    locks = SenechalShapeName.select().where(SenechalShapeName.room == pr.room)
    return [lock.shape.uuid for lock in locks if has_ownership(lock.shape, pr, edit=True)]
