"""Tests des noms de tokens (C4) : ce que reçoit chaque joueur, et le verrou du MJ."""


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
    assert transform_shape(shape, campagne["alice"]).name == "Forme inconnue"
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
