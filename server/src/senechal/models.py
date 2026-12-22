"""Tables propres à Sénéchal.

Elles sont créées au démarrage si elles n'existent pas (`create_tables`), sans passer par les versions de sauvegarde
de PlanarAlly (src/save.py) : les migrations de PlanarAlly restent intactes et les fusions sans conflit.
Les clés étrangères vers les tables de PlanarAlly suppriment nos lignes en cascade.
"""

import json
from datetime import UTC, datetime
from typing import cast

from peewee import BooleanField, DateTimeField, ForeignKeyField, TextField

from ..db.base import BaseDbModel
from ..db.db import db
from ..db.models.room import Room
from ..db.models.shape import Shape
from ..db.models.user import User


class SenechalRoomSettings(BaseDbModel):
    """Réglages de campagne ajoutés par Sénéchal."""

    room = cast(Room, ForeignKeyField(Room, backref="senechal_settings", unique=True, on_delete="CASCADE"))
    # Saisie des résultats de vrais dés
    manual_dice = cast(bool, BooleanField(default=True))

    @classmethod
    def for_room(cls, room: Room) -> "SenechalRoomSettings":
        settings, _ = cls.get_or_create(room=room)
        return settings


class SenechalDiceRoll(BaseDbModel):
    """Historique des jets tirés par le serveur (C1)."""

    room = cast(Room, ForeignKeyField(Room, backref="senechal_dice_rolls", on_delete="CASCADE"))
    # Utilisateur qui a réellement lancé les dés
    rolled_by = cast(User, ForeignKeyField(User, backref="senechal_dice_rolls", on_delete="CASCADE"))
    # Le jet a été lancé par un MJ (ses jets « pour soi » restent privés)
    by_dm = cast(bool, BooleanField(default=False))
    # Nom affiché comme auteur du jet (le joueur, ou le joueur contrôlé par le MJ)
    player = cast(str, TextField())
    # Date UTC, sans fuseau (format de date de peewee)
    created_at = cast(datetime, DateTimeField(default=lambda: datetime.now(UTC).replace(tzinfo=None)))
    # Expression telle qu'affichée (libellé ou expression avec variables)
    input = cast(str | None, TextField(null=True))
    # Expression réellement lancée
    expression = cast(str, TextField())
    share_with = cast(str, TextField())
    # Joueurs destinataires (liste JSON) quand share_with vaut « players »
    targets = cast(str, TextField(default="[]"))
    manual = cast(bool, BooleanField(default=False))
    # RollResult de @planarally/dice, en JSON
    result = cast(str, TextField())

    @property
    def target_names(self) -> list[str]:
        return json.loads(self.targets)


class SenechalShapeName(BaseDbModel):
    """Nom de token imposé par le MJ (C4) : ses propriétaires ne peuvent ni le changer, ni le montrer ou le cacher."""

    shape = cast(Shape, ForeignKeyField(Shape, primary_key=True, backref="senechal_name", on_delete="CASCADE"))
    room = cast(Room, ForeignKeyField(Room, backref="senechal_shape_names", on_delete="CASCADE"))


class SenechalPlayerCharacter(BaseDbModel):
    """Personnage créé par un joueur (C11), un seul par campagne."""

    room = cast(Room, ForeignKeyField(Room, backref="senechal_player_characters", on_delete="CASCADE"))
    user = cast(User, ForeignKeyField(User, backref="senechal_player_characters", on_delete="CASCADE"))
    shape = cast(Shape, ForeignKeyField(Shape, backref="senechal_player_character", on_delete="CASCADE"))

    class Meta:  # pyright: ignore [reportIncompatibleVariableOverride]
        indexes = ((("room", "user"), True),)


def _utc_now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


class SenechalTakeover(BaseDbModel):
    """Prise de contrôle d'un joueur par le MJ, « jouer en tant que » (C3)."""

    room = cast(Room, ForeignKeyField(Room, backref="senechal_takeovers", on_delete="CASCADE"))
    dm = cast(User, ForeignKeyField(User, backref="senechal_takeovers_as_dm", on_delete="CASCADE"))
    player = cast(User, ForeignKeyField(User, backref="senechal_takeovers_as_player", on_delete="CASCADE"))
    # pending (en attente d'accord), active, refused, ended
    status = cast(str, TextField(default="pending"))
    # Dates UTC, sans fuseau
    requested_at = cast(datetime, DateTimeField(default=_utc_now))
    granted_at = cast(datetime | None, DateTimeField(null=True))
    # Accordée faute de réponse du joueur dans le délai
    auto_granted = cast(bool, BooleanField(default=False))
    ended_at = cast(datetime | None, DateTimeField(null=True))
    # « player » (le joueur a repris la main) ou « dm » (le MJ l'a rendue)
    ended_by = cast(str | None, TextField(null=True))


class SenechalTakeoverAction(BaseDbModel):
    """Journal des actions faites par le MJ au nom du joueur (C3), consultable par le joueur."""

    takeover = cast(SenechalTakeover, ForeignKeyField(SenechalTakeover, backref="actions", on_delete="CASCADE"))
    created_at = cast(datetime, DateTimeField(default=_utc_now))
    description = cast(str, TextField())


db.create_tables(
    [
        SenechalRoomSettings,
        SenechalDiceRoll,
        SenechalShapeName,
        SenechalPlayerCharacter,
        SenechalTakeover,
        SenechalTakeoverAction,
    ],
    safe=True,
)
