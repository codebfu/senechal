"""Prise de contrôle d'un joueur par le MJ (C3) : « jouer en tant que » et « voir comme »."""

import asyncio
from typing import Any

from pydantic import ValidationError

from .... import auth
from ....app import app, sio
from ....db.models.player_room import PlayerRoom
from ....db.models.room import Room
from ....db.models.shape import Shape
from ....db.models.shape_owner import ShapeOwner
from ....db.models.user import User
from ....logs import logger
from ....models.role import Role
from ....senechal import takeover as tk
from ....senechal.models import SenechalTakeover, SenechalTakeoverAction
from ....senechal.schemas import (
    TakeoverActionInfo,
    TakeoverAnswer,
    TakeoverEnd,
    TakeoverInfo,
    TakeoverRequest,
    TakeoverResponse,
    TakeoverSnapshot,
    ViewAsSet,
)
from ....state.game import game_state
from ...helpers import _send_game
from ..constants import GAME_NS


def _iso(value) -> str:
    return value.isoformat() + "Z"


def _info(takeover: SenechalTakeover) -> TakeoverInfo:
    return TakeoverInfo(
        id=takeover.id,
        dm=takeover.dm.name,
        player=takeover.player.name,
        status=takeover.status,  # type: ignore[arg-type]
        deadline=_iso(tk.deadline(takeover)),
        autoGranted=takeover.auto_granted,
    )


def _action_info(action: SenechalTakeoverAction) -> TakeoverActionInfo:
    return TakeoverActionInfo(
        id=action.id,
        takeover=action.takeover_id,  # type: ignore[attr-defined]
        timestamp=_iso(action.created_at),
        description=action.description,
    )


def _error(message: str) -> dict[str, Any]:
    return TakeoverResponse(error=message).model_dump()


async def broadcast_takeovers(room: Room) -> None:
    """Tous les participants voient qui est contrôlé par le MJ (indicateur)."""
    data = [_info(takeover).model_dump() for takeover in tk.current(room)]
    for sid in game_state.get_sids(room=room):
        await _send_game("Senechal.Takeover.State", data, room=sid)


async def notify_actions(takeover: SenechalTakeover, since_id: int) -> None:
    """Envoie au joueur les entrées de son journal ajoutées depuis `since_id`."""
    actions = SenechalTakeoverAction.select().where(
        (SenechalTakeoverAction.takeover == takeover) & (SenechalTakeoverAction.id > since_id)
    )
    data = [_action_info(action).model_dump() for action in actions]
    if not data:
        return
    for sid, pr in game_state.get_t(room=takeover.room):
        if pr.player == takeover.player:
            await _send_game("Senechal.Takeover.Journal.Add", data, room=sid)


def _last_action_id(takeover: SenechalTakeover) -> int:
    last = (
        SenechalTakeoverAction.select(SenechalTakeoverAction.id)
        .where(SenechalTakeoverAction.takeover == takeover)
        .order_by(SenechalTakeoverAction.id.desc())
        .first()
    )
    return 0 if last is None else last.id


async def log_action(takeover: SenechalTakeover, description: str) -> None:
    """Note une action faite par le MJ au nom du joueur, et la montre tout de suite au joueur."""
    since = _last_action_id(takeover)
    tk.log(takeover, description)
    await notify_actions(takeover, since)


# Accord automatique au bout du délai (les tâches sont gardées pour ne pas être ramassées en cours de route)
_timers: set[asyncio.Task] = set()


async def _grant_when_due(takeover_id: int) -> None:
    await asyncio.sleep(tk.CONSENT_DELAY.total_seconds() + 0.5)
    takeover = SenechalTakeover.get_or_none(SenechalTakeover.id == takeover_id)
    if takeover is None:
        return
    since = _last_action_id(takeover)
    if tk.grant_if_due(takeover):
        await notify_actions(takeover, since)
        await broadcast_takeovers(takeover.room)


def _player_room(room: Room, name: str) -> PlayerRoom | None:
    return (
        PlayerRoom.select()
        .join(User)
        .where((PlayerRoom.room == room) & (PlayerRoom.role == Role.PLAYER) & (User.name == name))
        .first()
    )


def _is_player_of(room: Room, name: str) -> bool:
    return _player_room(room, name) is not None


@sio.on("Senechal.Takeover.Request", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def request_takeover(sid: str, raw_data: Any):
    pr: PlayerRoom = game_state.get(sid)
    if pr.role != Role.DM:
        logger.warning(f"{pr.player.name} attempted to take control of a player as a non DM.")
        return _error("Seul le MJ peut prendre le contrôle d'un joueur")
    try:
        data = TakeoverRequest(**raw_data)
    except (TypeError, ValidationError):
        return _error("Demande invalide")

    target = _player_room(pr.room, data.player)
    if target is None:
        return _error(f"{data.player} n'est pas un joueur de cette campagne")

    try:
        takeover = tk.request(pr.room, pr.player, target.player)
    except tk.TakeoverError as error:
        return _error(str(error))

    task = asyncio.create_task(_grant_when_due(takeover.id))
    _timers.add(task)
    task.add_done_callback(_timers.discard)

    await notify_actions(takeover, 0)
    await broadcast_takeovers(pr.room)
    return TakeoverResponse().model_dump()


def _get_takeover(pr: PlayerRoom, takeover_id: int) -> SenechalTakeover | None:
    takeover = SenechalTakeover.get_or_none(SenechalTakeover.id == takeover_id)
    if takeover is None or takeover.room != pr.room:
        return None
    return takeover


@sio.on("Senechal.Takeover.Answer", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def answer_takeover(sid: str, raw_data: Any):
    pr: PlayerRoom = game_state.get(sid)
    try:
        data = TakeoverAnswer(**raw_data)
    except (TypeError, ValidationError):
        return _error("Réponse invalide")

    takeover = _get_takeover(pr, data.id)
    if takeover is None or takeover.player != pr.player:
        return _error("Demande introuvable")

    since = _last_action_id(takeover)
    try:
        # Le délai a pu expirer juste avant la réponse
        if not tk.grant_if_due(takeover):
            tk.answer(takeover, data.accept)
    except tk.TakeoverError as error:
        return _error(str(error))

    await notify_actions(takeover, since)
    await broadcast_takeovers(pr.room)
    return TakeoverResponse().model_dump()


@sio.on("Senechal.Takeover.End", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def end_takeover(sid: str, raw_data: Any):
    pr: PlayerRoom = game_state.get(sid)
    try:
        data = TakeoverEnd(**raw_data)
    except (TypeError, ValidationError):
        return _error("Demande invalide")

    takeover = _get_takeover(pr, data.id)
    if takeover is None:
        return _error("Prise de contrôle introuvable")
    if takeover.player == pr.player:
        by = "player"
    elif pr.role == Role.DM:
        by = "dm"
    else:
        return _error("Prise de contrôle introuvable")

    since = _last_action_id(takeover)
    try:
        tk.end(takeover, by)
    except tk.TakeoverError as error:
        return _error(str(error))

    await notify_actions(takeover, since)
    await broadcast_takeovers(pr.room)
    return TakeoverResponse().model_dump()


async def log_dm_moves(pr: PlayerRoom, shapes: list[Shape]) -> None:
    """Journal : tokens d'un joueur déplacés par le MJ pendant qu'il joue à sa place."""
    if pr.role != Role.DM or not shapes:
        return
    for takeover in tk.current(pr.room):
        if takeover.status != "active" or takeover.dm != pr.player:
            continue
        owned = [
            shape
            for shape in shapes
            if ShapeOwner.get_or_none(
                (ShapeOwner.shape == shape) & (ShapeOwner.user == takeover.player) & ShapeOwner.movement_access
            )
            is not None
        ]
        for shape in owned:
            await log_action(takeover, f"Déplacement de « {shape.name or 'token'} »")


# « Voir comme » : sid du MJ → (campagne, joueur). Accès direct, sans accord, mais signalé au joueur.
_view_as: dict[str, tuple[int, str]] = {}


def viewers_of(room: Room, player_name: str) -> list[str]:
    names = set()
    for sid, (room_id, viewed) in _view_as.items():
        if room_id == room.id and viewed == player_name and game_state.has_sid(sid):
            names.add(game_state.get(sid).player.name)
    return sorted(names)


async def _notify_viewed(room: Room, player_name: str) -> None:
    viewers = viewers_of(room, player_name)
    for sid, pr in game_state.get_t(room=room):
        if pr.player.name == player_name:
            await _send_game("Senechal.ViewAs.State", viewers, room=sid)


@sio.on("Senechal.ViewAs.Set", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def set_view_as(sid: str, raw_data: Any):
    pr: PlayerRoom = game_state.get(sid)
    if pr.role != Role.DM:
        logger.warning(f"{pr.player.name} attempted to view as another player as a non DM.")
        return _error("Seul le MJ peut voir comme un joueur")
    try:
        data = ViewAsSet(**raw_data)
    except (TypeError, ValidationError):
        return _error("Demande invalide")

    if data.player is not None and not _is_player_of(pr.room, data.player):
        return _error(f"{data.player} n'est pas un joueur de cette campagne")

    previous = _view_as.pop(sid, None)
    if data.player is not None:
        _view_as[sid] = (pr.room.id, data.player)
    if previous is not None:
        await _notify_viewed(pr.room, previous[1])
    if data.player is not None:
        await _notify_viewed(pr.room, data.player)
    return TakeoverResponse().model_dump()


async def forget_view_as(sid: str) -> None:
    """Le MJ se déconnecte : le joueur n'est plus regardé."""
    previous = _view_as.pop(sid, None)
    if previous is None:
        return
    room = Room.get_or_none(Room.id == previous[0])
    if room is not None:
        await _notify_viewed(room, previous[1])


@sio.on("Senechal.Takeover.Get", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def get_takeovers(sid: str, _data: Any = None):
    pr: PlayerRoom = game_state.get(sid)
    takeovers = [_info(takeover) for takeover in tk.current(pr.room)]
    journal = [] if pr.role == Role.DM else [_action_info(a) for a in tk.journal(pr.room, pr.player)]
    return TakeoverSnapshot(
        takeovers=takeovers, journal=journal, viewedBy=viewers_of(pr.room, pr.player.name)
    ).model_dump()
