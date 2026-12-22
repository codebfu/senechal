"""Envoi d'une même image seule et dans une carte .dd2vtt : l'image n'est enregistrée qu'une fois."""

import asyncio
import uuid
from unittest.mock import AsyncMock, Mock

import pytest


@pytest.mark.parametrize("kinds", [("regular", "ddraft"), ("ddraft", "regular"), ("ddraft", "ddraft")])
def test_same_image_as_map_and_picture(campagne, monkeypatch, kinds):
    from src.api.models.asset import ApiAssetUpload
    from src.api.socket.asset_manager import core
    from src.db.models.asset import Asset
    from src.db.models.asset_entry import AssetEntry

    user = campagne["users"]["mj"]
    monkeypatch.setattr(core.asset_state, "get_user", lambda _sid: user)
    monkeypatch.setattr(core, "get_storage", lambda: Mock(exists=AsyncMock(return_value=True)))
    monkeypatch.setattr(Asset, "generate_thumbnails", AsyncMock())
    upload = ApiAssetUpload(
        uuid="envoi",
        name="grotte",
        directory=AssetEntry.get_root_folder(user).id,
        newDirectories=[],
        slice=0,
        totalSlices=1,
        data=b"",
    )
    image = uuid.uuid4().bytes

    assets = [asyncio.run(core.handle_regular_file(upload, image, kind, "grotte", "png", "sid"))[0] for kind in kinds]

    assert assets[0].id == assets[1].id
    # Les données de la carte restent utilisables quel que soit l'ordre des envois
    assert Asset.get_by_id(assets[0].id).kind == "ddraft"
