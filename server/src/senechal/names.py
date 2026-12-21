"""Noms des tokens (C4).

- Par défaut, seuls les propriétaires d'un token et le MJ voient son nom ; les autres joueurs ne reçoivent
  aucun nom (chaîne vide), pas même un libellé générique.
- Le MJ peut imposer un nom : ses propriétaires ne peuvent alors ni le changer, ni le montrer ou le cacher.
"""

from ..db.models.player_room import PlayerRoom
from ..db.models.shape import Shape
from ..models.role import Role
from .models import SenechalShapeName

# Nom envoyé aux joueurs qui ne doivent pas voir le nom d'un token
HIDDEN_NAME = ""


def is_name_locked(shape: Shape) -> bool:
    return SenechalShapeName.get_or_none(SenechalShapeName.shape == shape) is not None


def name_locked_for(pr: PlayerRoom, shape: Shape) -> bool:
    """Le nom de ce token est imposé par le MJ et ce joueur n'est pas MJ."""
    return pr.role != Role.DM and is_name_locked(shape)
