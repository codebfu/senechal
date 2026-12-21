"""Tests des noms de tokens (C4) : ce que reçoit chaque joueur, et le verrou du MJ."""

import uuid

import pytest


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
    return {"shape": shape, **players}


def test_hidden_name_is_not_sent_to_other_players(campagne):
    from src.transform.to_api.shape import transform_shape

    shape = campagne["shape"]
    # Nom caché par défaut
    assert shape.name_visible is False
    assert transform_shape(shape, campagne["alice"]).name == "Vael"
    assert transform_shape(shape, campagne["mj"]).name == "Vael"
    # Aucun nom, pas même « ? »
    assert transform_shape(shape, campagne["bruno"]).name == ""

    shape.name_visible = True
    shape.save()
    assert transform_shape(shape, campagne["bruno"]).name == "Vael"


def test_unnamed_shape_keeps_its_default_name_for_owners(campagne):
    from src.transform.to_api.shape import transform_shape

    shape = campagne["shape"]
    shape.name = None
    shape.save()
    assert transform_shape(shape, campagne["alice"]).name == "Unknown Shape"
    assert transform_shape(shape, campagne["bruno"]).name == ""


def test_name_lock_applies_to_players_only(campagne):
    from src.senechal.models import SenechalShapeName
    from src.senechal.names import is_name_locked, name_locked_for

    shape = campagne["shape"]
    assert not is_name_locked(shape)
    assert not name_locked_for(campagne["alice"], shape)

    SenechalShapeName.create(shape=shape, room=campagne["mj"].room)
    assert is_name_locked(shape)
    assert name_locked_for(campagne["alice"], shape)
    assert not name_locked_for(campagne["mj"], shape)

    # Le verrou disparaît avec le token
    shape.delete_instance(recursive=True)
    assert SenechalShapeName.select().where(SenechalShapeName.shape == shape.uuid).count() == 0
