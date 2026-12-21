"""Règles de visibilité des jets (C5), sans dépendance à la base de données."""


def can_see(
    *,
    viewer: str,
    viewer_is_dm: bool,
    rolled_by: str,
    player: str,
    by_dm: bool,
    share_with: str,
    targets: list[str],
) -> bool:
    """Indique si `viewer` peut voir un jet.

    - Celui qui a lancé les dés et le joueur au nom duquel ils ont été lancés voient toujours le jet.
    - « all » : tout le monde.
    - Le MJ voit tous les jets des joueurs ; seuls les jets « pour soi » d'un MJ restent privés.
    - « players » : les joueurs listés dans `targets`.
    """
    if viewer in (rolled_by, player):
        return True
    if share_with == "all":
        return True
    if viewer_is_dm:
        return not (by_dm and share_with == "none")
    if share_with == "players":
        return viewer in targets
    return False
