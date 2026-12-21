"""Configuration commune des tests serveur.

Les tests qui touchent la base utilisent une base SQLite en mémoire : src.db.db ouvre la sauvegarde désignée par
src.utils.SAVE_PATH dès son importation, il faut donc la remplacer avant toute autre importation de src.
"""

from pathlib import Path

import pytest

import src.utils

src.utils.SAVE_PATH = Path(":memory:")


@pytest.fixture(scope="session")
def database():
    from src.db.db import db
    from src.save import SAVE_VERSION, create_new_db

    assert str(db.database) == ":memory:"
    create_new_db(db, SAVE_VERSION)
    import src.senechal.models  # noqa: F401  (tables Sénéchal)

    return db
