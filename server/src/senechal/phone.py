"""Page téléphone (C6) : tokens qu'un joueur peut choisir comme personnage."""

from peewee import JOIN

from ..db.models.character import Character
from ..db.models.floor import Floor
from ..db.models.layer import Layer
from ..db.models.location import Location
from ..db.models.room import Room
from ..db.models.shape import Shape
from ..db.models.shape_owner import ShapeOwner
from ..db.models.user import User


def owned_tokens(room: Room, player: User) -> list[Shape]:
    """
    Tokens de la campagne dont le joueur a l'accès complet (modification), toutes cartes confondues,
    et ses personnages qui ne sont pas encore sur une carte.
    """
    return list(
        Shape.select()
        .join(ShapeOwner)
        .switch(Shape)
        .join(Layer, JOIN.LEFT_OUTER)
        .join(Floor, JOIN.LEFT_OUTER)
        .join(Location, JOIN.LEFT_OUTER)
        .switch(Shape)
        .join(Character, JOIN.LEFT_OUTER, on=(Character.shape == Shape.uuid))
        .where(
            ((Location.room == room) | (Shape.layer.is_null() & (Character.campaign == room)))
            & (ShapeOwner.user == player)
            & ShapeOwner.edit_access
        )
        .order_by(Shape.name)
    )
