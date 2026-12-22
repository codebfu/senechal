"""Messages échangés avec le client pour les fonctions Sénéchal (types reportés à la main dans client/src/apiTypes.ts)."""

from typing import Literal

from pydantic import BaseModel, Field


class TakeoverInfo(BaseModel):
    """Prise de contrôle en attente ou en cours (C3), connue de tous les participants (indicateur)."""

    id: int
    dm: str
    player: str
    status: Literal["pending", "active"]
    # Fin du délai de réponse du joueur, ISO 8601
    deadline: str
    autoGranted: bool


class TakeoverActionInfo(BaseModel):
    id: int
    takeover: int
    timestamp: str
    description: str


class TakeoverSnapshot(BaseModel):
    takeovers: list[TakeoverInfo]
    # Journal des prises de contrôle du demandeur (vide pour le MJ)
    journal: list[TakeoverActionInfo]
    # MJ qui « voient comme » le demandeur
    viewedBy: list[str]


class TakeoverRequest(BaseModel):
    player: str = Field(max_length=200)


class TakeoverAnswer(BaseModel):
    id: int
    accept: bool


class TakeoverEnd(BaseModel):
    id: int


class TakeoverResponse(BaseModel):
    error: str | None = None


class ViewAsSet(BaseModel):
    # Joueur dont le MJ prend la vue, ou None pour arrêter
    player: str | None = Field(default=None, max_length=200)


class PhoneToken(BaseModel):
    uuid: str
    name: str
    # Carte où se trouve le token, vide si le personnage n'est pas encore posé
    location: str


class PhoneInfo(BaseModel):
    """Ce que la page téléphone affiche, sans charger la carte."""

    room: str
    diceEnabled: bool
    isDm: bool
    tokens: list[PhoneToken]
