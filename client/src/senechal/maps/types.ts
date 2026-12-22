import type { VisionBlock } from "../../game/systems/properties/types";

// Coordonnées en cases, depuis le coin haut gauche de l'image
export interface MapPoint {
    x: number;
    y: number;
}

export interface MapWall {
    points: MapPoint[];
    vision: VisionBlock;
    movement: boolean;
}

export interface MapDoor extends MapWall {
    closed: boolean;
    secret: boolean;
}

export interface MapLight {
    position: MapPoint;
    // Rayons en cases : lumière vive, puis lumière faible au-delà
    bright: number;
    dim: number;
    colour: string;
    opacity: number;
    angle: number;
    direction: number;
    active: boolean;
}

// Ce qui ne peut pas être repris à l'identique
export type MapWarning = "hex" | "one_way" | "levels";

/** Carte importée, quel que soit le format d'origine. */
export interface ImportedMap {
    name: string;
    columns: number;
    rows: number;
    // Décalage de l'image par rapport à la grille, en cases
    offset: MapPoint;
    // Image contenue dans le fichier, ou nom de l'image à fournir à part
    image: File | undefined;
    imageName: string | undefined;
    walls: MapWall[];
    doors: MapDoor[];
    lights: MapLight[];
    warnings: MapWarning[];
}

export type MapImportErrorCode = "invalid" | "unknown_format" | "no_image" | "size" | "upload" | "location";

export class MapImportError extends Error {
    constructor(readonly code: MapImportErrorCode) {
        super(code);
    }
}
