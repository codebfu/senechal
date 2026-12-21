"""Page téléphone (C6) : tokens proposés comme personnage."""


def test_seul_le_proprietaire_voit_son_token(campagne):
    from src.senechal.phone import owned_tokens

    users = campagne["users"]
    room = campagne["alice"].room
    assert [shape.uuid for shape in owned_tokens(room, users["alice"])] == [campagne["shape"].uuid]
    assert owned_tokens(room, users["bruno"]) == []


def test_un_acces_en_lecture_seule_ne_suffit_pas(campagne):
    from src.db.models.shape_owner import ShapeOwner
    from src.senechal.phone import owned_tokens

    users = campagne["users"]
    ShapeOwner.create(
        shape=campagne["shape"], user=users["bruno"], edit_access=False, vision_access=True, movement_access=False
    )
    assert owned_tokens(campagne["alice"].room, users["bruno"]) == []
