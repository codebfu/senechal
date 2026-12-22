"""Personnage créé par un joueur (C11) : un seul par joueur et par campagne, d'abord sans token sur la carte.

C'est un personnage de PlanarAlly (`Character`) dont la forme n'a pas de calque : la fiche du mod `senechal.sheet` y est
attachée, et la forme devient un token quand le joueur ou le MJ la glisse sur la carte.
"""

import hashlib
import uuid
from pathlib import Path

from ..db.db import db
from ..db.models.asset import Asset
from ..db.models.asset_rect import AssetRect
from ..db.models.character import Character
from ..db.models.player_room import PlayerRoom
from ..db.models.shape import Shape
from ..db.models.shape_data_block import ShapeDataBlock
from ..db.models.shape_owner import ShapeOwner
from ..models.access import has_ownership
from ..models.role import Role
from ..storage import get_storage
from .models import SenechalPlayerCharacter

TOKEN_IMAGE = Path(__file__).parent / "images" / "personnage.png"
# Une case de la grille (DEFAULT_GRID_SIZE du client)
TOKEN_SIZE = 50
SHEET_SOURCE = "senechal.sheet"
SHEET_NAME = "personnage"
# Token name until the sheet is named (also known by the senechal.sheet mod)
NEW_CHARACTER_NAME = "Nouveau personnage"


async def token_asset() -> Asset:
    """Image neutre des personnages créés par les joueurs, enregistrée comme une ressource ordinaire."""
    data = TOKEN_IMAGE.read_bytes()
    file_hash = hashlib.sha1(data).hexdigest()
    storage = get_storage()
    if not await storage.exists(file_hash):
        await storage.store(file_hash, data)
    asset, created = Asset.get_or_create(
        file_hash=file_hash, defaults={"kind": "regular", "extension": "png", "file_size": len(data)}
    )
    if created:
        await asset.generate_thumbnails()
    return asset


def find_character(pr: PlayerRoom) -> Shape | None:
    """Personnage du joueur : celui qu'il a créé, sinon un token du MJ qui a déjà une fiche."""
    link = SenechalPlayerCharacter.get_or_none(room=pr.room, user=pr.player)
    if link is not None and has_ownership(link.shape, pr, edit=True):
        return link.shape
    shapes = (
        Shape.select()
        .join(ShapeOwner)
        .switch(Shape)
        .join(ShapeDataBlock)
        .where(
            (ShapeOwner.user == pr.player)
            & ShapeOwner.edit_access
            & (ShapeDataBlock.source == SHEET_SOURCE)
            & (ShapeDataBlock.name == SHEET_NAME)
        )
        .order_by(ShapeDataBlock.id)
    )
    return next((shape for shape in shapes if shape.room == pr.room), None)


def _create(pr: PlayerRoom, asset: Asset, name: str) -> tuple[Shape, Character]:
    """Character off the map, with the neutral token: it is placed by dragging it from the characters list."""
    shape = Shape.create(uuid=str(uuid.uuid4()), type_="assetrect", x=0, y=0, name=name, index=0)
    AssetRect.create(shape=shape, width=TOKEN_SIZE, height=TOKEN_SIZE, asset=asset)
    return shape, Character.create(shape=shape, campaign=pr.room)


async def new_character(pr: PlayerRoom) -> tuple[Shape, Character]:
    """New character of the DM (an NPC or a future player character), owned by nobody: only the DM sees it."""
    asset = await token_asset()
    with db.atomic():
        return _create(pr, asset, NEW_CHARACTER_NAME)


async def own_character(pr: PlayerRoom) -> tuple[Shape, Character | None]:
    """Personnage du joueur, créé s'il n'en a pas. Renvoie aussi le `Character` s'il vient d'être créé."""
    asset = await token_asset()
    # Aucune attente (await) à partir d'ici : deux demandes simultanées ne créent qu'un personnage
    if (shape := find_character(pr)) is not None:
        return shape, None
    with db.atomic():
        shape, character = _create(pr, asset, pr.player.name)
        ShapeOwner.create(shape=shape, user=pr.player, edit_access=True, vision_access=True, movement_access=True)
        # Le MJ a pu retirer au joueur son personnage précédent
        SenechalPlayerCharacter.delete().where(
            (SenechalPlayerCharacter.room == pr.room) & (SenechalPlayerCharacter.user == pr.player)
        ).execute()
        SenechalPlayerCharacter.create(room=pr.room, user=pr.player, shape=shape)
    return shape, character


def can_place(pr: PlayerRoom, shape: Shape) -> bool:
    """Un joueur peut poser son propre personnage tant qu'il n'est sur aucune carte ; le MJ déplace tout."""
    return (
        pr.role == Role.PLAYER and shape.layer is None and shape.room == pr.room and has_ownership(shape, pr, edit=True)
    )
