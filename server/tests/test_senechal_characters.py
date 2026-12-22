"""Personnage créé par un joueur (C11)."""

import asyncio
from unittest.mock import AsyncMock, Mock

import pytest


@pytest.fixture
def characters(campagne, monkeypatch):
    from src.db.models.asset import Asset
    from src.senechal import characters

    monkeypatch.setattr(characters, "get_storage", lambda: Mock(exists=AsyncMock(return_value=True)))
    monkeypatch.setattr(Asset, "generate_thumbnails", AsyncMock())
    return characters


def own(characters, pr):
    return asyncio.run(characters.own_character(pr))


def test_un_seul_personnage_par_joueur(campagne, characters):
    async def twice():
        return await asyncio.gather(*(characters.own_character(campagne["bruno"]) for _ in range(2)))

    (first, created), (second, again) = asyncio.run(twice())
    assert first.uuid == second.uuid
    assert created is not None
    assert again is None
    assert first.layer is None
    assert first.room == campagne["bruno"].room


def test_visible_par_son_joueur_et_le_mj_seulement(campagne, characters):
    from src.models.access import has_ownership
    from src.senechal.phone import owned_tokens

    shape, _ = own(characters, campagne["bruno"])
    assert has_ownership(shape, campagne["bruno"], edit=True)
    assert has_ownership(shape, campagne["mj"], edit=True)
    assert not has_ownership(shape, campagne["alice"], edit=True)

    # Le téléphone propose aussi un personnage qui n'est pas encore posé
    users, room = campagne["users"], campagne["bruno"].room
    assert [token.uuid for token in owned_tokens(room, users["bruno"])] == [shape.uuid]
    assert shape.uuid not in [token.uuid for token in owned_tokens(room, users["alice"])]


def test_token_du_mj_avec_une_fiche(campagne, characters):
    from src.db.models.shape_data_block import ShapeDataBlock

    ShapeDataBlock.create(source="senechal.sheet", name="personnage", data="{}", shape=campagne["shape"])
    shape, created = own(characters, campagne["alice"])
    assert shape == campagne["shape"]
    assert created is None


def test_personnage_retire_ou_supprime(campagne, characters):
    from src.db.models.shape_owner import ShapeOwner

    first, _ = own(characters, campagne["bruno"])
    ShapeOwner.delete().where(ShapeOwner.shape == first).execute()
    second, created = own(characters, campagne["bruno"])
    assert created is not None
    second.delete_instance(True)
    third, created = own(characters, campagne["bruno"])
    assert created is not None
    assert len({first.uuid, second.uuid, third.uuid}) == 3


def test_un_joueur_ne_pose_que_son_personnage(campagne, characters):
    shape, _ = own(characters, campagne["bruno"])
    assert characters.can_place(campagne["bruno"], shape)
    assert not characters.can_place(campagne["alice"], shape)
    # Déjà sur une carte : seul le MJ le change de carte
    assert not characters.can_place(campagne["alice"], campagne["shape"])
    shape.layer = campagne["shape"].layer
    assert not characters.can_place(campagne["bruno"], shape)
