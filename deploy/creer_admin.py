"""Crée le compte administrateur de Sénéchal s'il n'existe pas encore.

Exécuté dans le conteneur par installer.sh, depuis /planarally :
le nom du compte est passé en argument et le mot de passe arrive sur l'entrée standard,
pour qu'il n'apparaisse ni dans la liste des processus ni dans les journaux.
La dernière ligne affichée est SENECHAL_ADMIN=cree ou SENECHAL_ADMIN=existe.
"""

import os
import sys

sys.path.insert(0, os.getcwd())

# L'import du serveur charge la configuration et met la base à niveau, comme la CLI de PlanarAlly.
from src import planarserver  # noqa: E402, F401
from src.db.models.user import User  # noqa: E402

nom = sys.argv[1]

if User.by_name(nom):
    print("SENECHAL_ADMIN=existe")
else:
    mot_de_passe = sys.stdin.readline().strip()
    if len(mot_de_passe) < 16:
        sys.exit("Mot de passe absent ou trop court sur l'entrée standard.")
    User.create_new(nom, mot_de_passe)
    print("SENECHAL_ADMIN=cree")
