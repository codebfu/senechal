"""Configuration commune des tests serveur.

Les tests qui touchent la base utilisent une base SQLite en mémoire : src.db.db ouvre la sauvegarde désignée par
src.utils.SAVE_PATH dès son importation, il faut donc la remplacer avant toute autre importation de src.
"""

import uuid
from pathlib import Path

import pytest

import src.utils

src.utils.SAVE_PATH = Path(":memory:")


@pytest.fixture(scope="session")
def database():
    from src.db.db import db
    from src.save import SAVE_VERSION, create_new_db

    assert str(db.database) == ":memory:"
    create_new_db(db, SAVE_VERSION)
    import src.senechal.models  # noqa: F401  (tables Sénéchal)

    return db


# Campagne de test : un MJ, deux joueurs (alice, bruno) et un token rectangulaire appartenant à alice
@pytest.fixture
def campagne(database):
    from src.db.create.floor import create_floor
    from src.db.models.floor import Floor
    from src.db.models.layer import Layer
    from src.db.models.location import Location
    from src.db.models.location_options import LocationOptions
    from src.db.models.player_room import PlayerRoom
    from src.db.models.rect import Rect
    from src.db.models.room import Room
    from src.db.models.shape import Shape
    from src.db.models.shape_owner import ShapeOwner
    from src.db.models.user import User
    from src.models.role import Role

    suffix = uuid.uuid4().hex[:8]
    users = {role: User.create_new(f"{role}-{suffix}", "mot-de-passe") for role in ("mj", "alice", "bruno")}
    room = Room.create(name=f"campagne-{suffix}", creator=users["mj"], default_options=LocationOptions.create())
    location = Location.create(room=room, name="start", index=1)
    create_floor(location, "ground")
    players = {
        role: PlayerRoom.create(
            player=user, room=room, role=Role.DM if role == "mj" else Role.PLAYER, active_location=location
        )
        for role, user in users.items()
    }
    layer = Layer.get(Layer.floor == Floor.get(Floor.location == location), Layer.name == "tokens")
    shape = Shape.create(uuid=str(uuid.uuid4()), layer=layer, type_="rect", x=0, y=0, name="Vael", index=0)
    Rect.create(shape=shape, width=1, height=1)
    ShapeOwner.create(shape=shape, user=users["alice"], edit_access=True, vision_access=True, movement_access=True)
    return {"shape": shape, "users": users, **players}
