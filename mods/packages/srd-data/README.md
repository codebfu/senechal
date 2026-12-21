# @senechal/srd-data

Contenu du SRD 5.2.1 (règles 2024), en français et en anglais : sorts, monstres, objets magiques, équipement,
classes et aptitudes, sous-classes, espèces, historiques, dons, états, chapitres de règles et termes de jeu.

## Origine des données

- Valeurs de jeu et texte anglais : [5e-database](https://github.com/5e-bits/5e-database), dossier `src/2024/en`.
- Texte français : PDF officiel du SRD 5.2.1 en français (`FR_SRD_CC_v5.2.1.pdf`, SHA-256
  `480604d949a3bb77f639cf31c1e9e1e7ebb04ae481d943db662ba546828d94bf`).

Les fichiers de `data/` sont générés ; ne pas les modifier à la main.

## Régénérer

Depuis ce dossier, avec les sources téléchargées dans `.cache/sources/` à la racine du dépôt :

```sh
cd scripts && uv run --no-project --with pymupdf --with scipy python build.py ../../../../.cache/sources/5e-database ../../../../.cache/sources/srd-fr/FR_SRD_CC_v5.2.1.pdf
```

Le rapprochement français / anglais se fait par les valeurs de jeu (niveau, école, classes et dés pour les sorts ;
points de vie et caractéristiques pour les monstres ; catégorie, rareté, sorts cités et nombres pour les objets magiques ;
tables du PDF pour les armes et armures) puis par affectation optimale. Les noms de termes et du matériel sont dans
`scripts/terms.json` et `scripts/overrides.json`. Les écarts restants sont listés dans `data/report.json`.

Licence : voir [ATTRIBUTION.md](ATTRIBUTION.md).
