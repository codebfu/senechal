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


db.create_tables([SenechalRoomSettings, SenechalDiceRoll, SenechalShapeName], safe=True)
