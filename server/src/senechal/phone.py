"""Page téléphone (C6) : tokens qu'un joueur peut choisir comme personnage."""

from ..db.models.floor import Floor
from ..db.models.layer import Layer
from ..db.models.location import Location
from ..db.models.room import Room
from ..db.models.shape import Shape
from ..db.models.shape_owner import ShapeOwner
from ..db.models.user import User


def owned_tokens(room: Room, player: User) -> list[Shape]:
    """Tokens de la campagne dont le joueur a l'accès complet (modification), toutes cartes confondues."""
    return list(
        Shape.select()
        .join(ShapeOwner)
        .switch(Shape)
        .join(Layer)
        .join(Floor)
        .join(Location)
        .where((Location.room == room) & (ShapeOwner.user == player) & ShapeOwner.edit_access)
        .order_by(Shape.name)
    )
