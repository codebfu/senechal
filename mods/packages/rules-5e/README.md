# @senechal/rules-5e

Moteur de règles D&D 5e 2024 (SRD 5.2.1), en TypeScript pur, sans dépendance à l'interface ni aux données.
Toutes les fonctions sont pures : elles prennent un état et renvoient un nouvel état.

| Module                    | Contenu                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `abilities`               | Modificateurs, bonus de maîtrise, compétences et leur caractéristique                                |
| `effects`                 | Modificateurs hiérarchiques (`d20.save.dex`, `ac`, `speed`…), avantage/désavantage, valeurs imposées |
| `conditions`              | Les 15 états 2024, épuisement (−2 aux jets d20 et −1,5 m par niveau)                                 |
| `classes`, `spellcasting` | Dés de vie, sauvegardes, emplacements (classe unique, multiclassage, pacte), DD et attaque des sorts |
| `character`               | Fiche dérivée : sauvegardes, compétences, passifs, initiative, CA, vitesse, PV max, dés de vie       |
| `combat`, `dice`          | Dégâts et défenses, PV temporaires, jets contre la mort, concentration, attaques d'arme, critiques   |
| `rest`                    | Repos court et long 2024, emplacements et ressources                                                 |
| `encounter`               | Budget de PX par personnage et PX par FP                                                             |

Les tests (`npm test`) comparent aussi le moteur aux tables de `@senechal/srd-data` : dés de vie, bonus de maîtrise,
emplacements de chaque classe à chaque niveau, PX de chaque monstre.
