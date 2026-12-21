# Sénéchal (C1) : les dés sont tirés par le serveur.
# Ce fichier remplace le relais de PlanarAlly, qui diffusait tel quel le résultat calculé par le navigateur
# (« Dice.Roll.Result » envoyé par le client) : un joueur pouvait donc le falsifier.
import json
from typing import Any

from pydantic import ValidationError

from ... import auth
from ...api.socket.constants import GAME_NS
from ...app import app, sio
from ...db.models.player_room import PlayerRoom
from ...logs import logger
from ...models.role import Role
from ...senechal import dice as dx
from ...senechal import takeover as tk
from ...senechal.models import SenechalDiceRoll, SenechalRoomSettings
from ...senechal.rolls import to_api, visible_to
from ...state.game import game_state
from ..helpers import _send_game
from ..models.dice.roll import DiceHistory, DiceRollRequest, DiceRollResponse
from .senechal.takeover import log_action

# Nombre de jets renvoyés à l'ouverture de la partie, et nombre maximal de jets parcourus pour les trouver
HISTORY_SIZE = 100
HISTORY_SCAN = 1000


def _error(message: str) -> dict[str, Any]:
    return DiceRollResponse(error=message).model_dump()


@sio.on("Dice.Roll", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def roll_dice(sid: str, raw_data: Any):
    pr: PlayerRoom = game_state.get(sid)

    try:
        request = DiceRollRequest(**raw_data)
    except (TypeError, ValidationError):
        logger.warning(f"{pr.player.name} sent an invalid dice roll request")
        return _error("Demande de jet invalide")

    if not pr.room.enable_dice:
        return _error("Les dés sont désactivés dans cette campagne")
    if request.manual is not None and not SenechalRoomSettings.for_room(pr.room).manual_dice:
        return _error("Le MJ a désactivé les jets manuels")

    # C3 : pendant une prise de contrôle, seul le MJ lance les dés du joueur
    takeover = None
    if request.asPlayer is not None and request.asPlayer != pr.player.name:
        if pr.role != Role.DM:
            return _error("Seul le MJ peut lancer les dés au nom d'un joueur")
        takeover = tk.active_for(pr.room, pr.player, request.asPlayer)
        if takeover is None:
            return _error(f"Vous ne jouez pas en tant que {request.asPlayer}")
    elif tk.active_on(pr.room, pr.player) is not None:
        return _error("Le MJ joue à votre place : reprenez la main pour lancer les dés")

    try:
        result = dx.roll(request.expression, request.manual)
    except dx.DiceError as error:
        return _error(str(error))

    record = SenechalDiceRoll.create(
        room=pr.room,
        rolled_by=pr.player,
        by_dm=pr.role == Role.DM,
        player=pr.player.name if takeover is None else takeover.player.name,
        input=request.input,
        expression=request.expression,
        share_with=request.shareWith,
        targets=json.dumps(request.targets if request.shareWith == "players" else []),
        manual=request.manual is not None,
        result=json.dumps(result),
    )
    roll = to_api(record)
    if takeover is not None:
        await log_action(takeover, f"Jet de dés : {request.input or request.expression} = {result['result']}")

    for p_sid, p_pr in game_state.get_t(room=pr.room):
        if p_sid != sid and visible_to(record, p_pr):
            await _send_game("Dice.Roll.Result", roll, room=p_sid)

    return DiceRollResponse(result=roll).model_dump()


@sio.on("Dice.History", namespace=GAME_NS)
@auth.login_required(app, sio, "game")
async def get_dice_history(sid: str, _data: Any = None):
    pr: PlayerRoom = game_state.get(sid)

    query = (
        SenechalDiceRoll.select()
        .where(SenechalDiceRoll.room == pr.room)
        .order_by(SenechalDiceRoll.id.desc())
        .limit(HISTORY_SCAN)
    )
    rolls = []
    for record in query:
        if visible_to(record, pr):
            rolls.append(to_api(record))
            if len(rolls) >= HISTORY_SIZE:
                break
    rolls.reverse()
    return DiceHistory(rolls=rolls).model_dump()
