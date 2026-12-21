from pydantic import BaseModel

from ...mods import ApiRoomMod
from .player import *


class RoomFeatures(BaseModel):
    chat: bool
    dice: bool
    # Sénéchal : saisie des résultats de vrais dés autorisée
    manualDice: bool = True


class RoomInfoSet(BaseModel):
    name: str
    creator: str
    invitationCode: str
    isLocked: bool
    clientUrl: str
    features: RoomFeatures
    mods: list[ApiRoomMod]
