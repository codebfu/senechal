"""Prise de contrôle d'un joueur par le MJ, « jouer en tant que » (C3).

1. Le MJ demande le contrôle : la demande est « pending ».
2. Le joueur accepte ou refuse ; sans réponse au bout de 30 secondes (même hors ligne), le contrôle est accordé.
3. Pendant la prise de contrôle (« active »), le MJ lance les dés au nom du joueur ; ses actions sont notées
   dans un journal que le joueur peut consulter.
4. Le joueur reprend la main quand il veut, le MJ peut aussi la rendre : la prise de contrôle est « ended ».

Ce module ne fait que la logique et la base de données ; les évènements Socket.IO sont dans
api/socket/senechal/takeover.py.
"""

from datetime import UTC, datetime, timedelta

from ..db.models.room import Room
from ..db.models.user import User
from .models import SenechalTakeover, SenechalTakeoverAction

CONSENT_DELAY = timedelta(seconds=30)
OPEN_STATUSES = ("pending", "active")


class TakeoverError(Exception):
    """Opération impossible ; le message est affiché tel quel à l'utilisateur."""


def utc_now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def deadline(takeover: SenechalTakeover) -> datetime:
    return takeover.requested_at + CONSENT_DELAY


def log(takeover: SenechalTakeover, description: str) -> SenechalTakeoverAction:
    return SenechalTakeoverAction.create(takeover=takeover, description=description)


def open_takeover(room: Room, player: User) -> SenechalTakeover | None:
    return SenechalTakeover.get_or_none(
        (SenechalTakeover.room == room)
        & (SenechalTakeover.player == player)
        & (SenechalTakeover.status.in_(OPEN_STATUSES))
    )


def request(room: Room, dm: User, player: User) -> SenechalTakeover:
    if open_takeover(room, player) is not None:
        raise TakeoverError(f"Une prise de contrôle de {player.name} est déjà en cours")
    takeover = SenechalTakeover.create(room=room, dm=dm, player=player)
    log(takeover, f"{dm.name} demande à jouer à votre place")
    return takeover


def _grant(takeover: SenechalTakeover, *, auto: bool, at: datetime | None = None) -> None:
    takeover.status = "active"
    takeover.granted_at = at or utc_now()
    takeover.auto_granted = auto
    takeover.save()
    if auto:
        log(takeover, "Contrôle accordé automatiquement au MJ (pas de réponse sous 30 secondes)")
    else:
        log(takeover, "Vous avez accepté que le MJ joue à votre place")


def grant_if_due(takeover: SenechalTakeover, at: datetime | None = None) -> bool:
    """Accorde le contrôle si le délai de réponse est écoulé. Renvoie True si l'état a changé."""
    at = at or utc_now()
    if takeover.status == "pending" and at >= deadline(takeover):
        _grant(takeover, auto=True, at=at)
        return True
    return False


def answer(takeover: SenechalTakeover, accept: bool) -> None:
    if takeover.status != "pending":
        raise TakeoverError("Cette demande n'est plus en attente")
    if accept:
        _grant(takeover, auto=False)
    else:
        takeover.status = "refused"
        takeover.ended_at = utc_now()
        takeover.ended_by = "player"
        takeover.save()
        log(takeover, "Vous avez refusé que le MJ joue à votre place")


def end(takeover: SenechalTakeover, by: str) -> None:
    if takeover.status not in OPEN_STATUSES:
        raise TakeoverError("Cette prise de contrôle est déjà terminée")
    was_pending = takeover.status == "pending"
    takeover.status = "ended"
    takeover.ended_at = utc_now()
    takeover.ended_by = by
    takeover.save()
    if by == "player":
        log(takeover, "Vous avez repris la main")
    elif was_pending:
        log(takeover, "Le MJ a annulé sa demande")
    else:
        log(takeover, "Le MJ vous a rendu la main")


def current(room: Room, at: datetime | None = None) -> list[SenechalTakeover]:
    """Prises de contrôle en attente ou en cours dans la campagne (en accordant celles dont le délai est écoulé)."""
    takeovers = list(
        SenechalTakeover.select().where((SenechalTakeover.room == room) & (SenechalTakeover.status.in_(OPEN_STATUSES)))
    )
    for takeover in takeovers:
        grant_if_due(takeover, at)
    return takeovers


def active_for(room: Room, dm: User, player_name: str) -> SenechalTakeover | None:
    """Prise de contrôle active de ce joueur par ce MJ."""
    for takeover in current(room):
        if takeover.status == "active" and takeover.dm == dm and takeover.player.name == player_name:
            return takeover
    return None


def active_on(room: Room, player: User) -> SenechalTakeover | None:
    """Prise de contrôle active de ce joueur, quel que soit le MJ."""
    takeover = open_takeover(room, player)
    if takeover is not None:
        grant_if_due(takeover)
        if takeover.status == "active":
            return takeover
    return None


def journal(room: Room, player: User, limit: int = 50) -> list[SenechalTakeoverAction]:
    """Dernières actions des prises de contrôle de ce joueur, de la plus ancienne à la plus récente."""
    actions = list(
        SenechalTakeoverAction.select()
        .join(SenechalTakeover)
        .where((SenechalTakeover.room == room) & (SenechalTakeover.player == player))
        .order_by(SenechalTakeoverAction.id.desc())
        .limit(limit)
    )
    actions.reverse()
    return actions
