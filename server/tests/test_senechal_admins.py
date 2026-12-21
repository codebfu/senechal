"""Plusieurs administrateurs dans la configuration (admin_user)."""

import pytest

from src.config.types import GeneralConfig


@pytest.mark.parametrize(
    ("admin_user", "admins"),
    [
        (None, set()),
        ("admin", {"admin"}),
        ([], set()),
        (["admin", "krapix"], {"admin", "krapix"}),
    ],
)
def test_is_admin(admin_user, admins):
    config = GeneralConfig(admin_user=admin_user)
    names = {"admin", "krapix", "alice", "adm", ""}
    assert {name for name in names if config.is_admin(name)} == admins
