from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

# Sénéchal (C5) : « players » partage le jet avec les joueurs listés dans `targets`.
# Le MJ voit tous les jets des joueurs, y compris « none » (pour soi) et « players ».
DiceShareWith = Literal["all", "dm", "none", "players"]


class DiceRollResult(BaseModel):
    player: str
    roll: str
    input: str | None = None
    shareWith: DiceShareWith
    # Sénéchal (C1) : identifiant du jet enregistré par le serveur
    id: int
    # Utilisateur qui a réellement lancé les dés (différent de `player` quand le MJ joue pour un joueur)
    rolledBy: str
    targets: list[str] = []
    # Résultat saisi à la main avec de vrais dés
    manual: bool = False
    # Date du jet, ISO 8601
    timestamp: str


class DiceRollRequest(BaseModel):
    """Sénéchal (C1) : demande de jet, tiré par le serveur."""

    # Expression numérique à lancer, variables déjà remplacées (par exemple « 1d20 + 5 »)
    expression: str
    # Texte affiché dans l'historique et chez les autres joueurs
    input: Annotated[str, StringConstraints(max_length=500)] | None = None
    shareWith: DiceShareWith
    # Noms des joueurs destinataires (bornés : ces champs sont enregistrés tels quels)
    targets: Annotated[list[Annotated[str, StringConstraints(max_length=200)]], Field(max_length=50)] = []
    # Jet manuel : valeurs des vrais dés, une liste par groupe de dés de l'expression
    manual: list[list[int]] | None = None
    # Sénéchal (C3) : le MJ lance au nom de ce joueur, dont il a pris le contrôle
    asPlayer: Annotated[str, StringConstraints(max_length=200)] | None = None


class DiceRollResponse(BaseModel):
    """Sénéchal (C1) : réponse à une demande de jet, soit le résultat, soit l'erreur à afficher."""

    result: DiceRollResult | None = None
    error: str | None = None


class DiceHistory(BaseModel):
    """Sénéchal (C1) : jets récents de la campagne visibles par le demandeur, du plus ancien au plus récent."""

    rolls: list[DiceRollResult]
