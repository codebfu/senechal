import tinycolor from "tinycolor2";
import { watch } from "vue";

import { assetSystem } from "../../assets";
import { assetState } from "../../assets/state";
import { getImageSrcFromHash } from "../../assets/utils";
import { l2gx, l2gy } from "../../core/conversions";
import { toGP, type GlobalPoint } from "../../core/geometry";
import { DEFAULT_GRID_SIZE } from "../../core/grid";
import { InvalidationMode, NO_SYNC, SERVER_SYNC, SyncMode } from "../../core/models/types";
import { sendNewLocation } from "../../game/api/emits/location";
import { socket } from "../../game/api/socket";
import { Colour } from "../../game/colour";
import type { IShape } from "../../game/interfaces/shape";
import { LayerName } from "../../game/models/floor";
import { setCenterPosition } from "../../game/position";
import { Asset } from "../../game/shapes/variants/asset";
import { Circle } from "../../game/shapes/variants/circle";
import { Polygon } from "../../game/shapes/variants/polygon";
import { auraSystem } from "../../game/systems/auras";
import { generateAuraId } from "../../game/systems/auras/utils";
import { floorSystem } from "../../game/systems/floors";
import { floorState } from "../../game/systems/floors/state";
import { gameState } from "../../game/systems/game/state";
import { doorSystem } from "../../game/systems/logic/door";
import { propertiesSystem } from "../../game/systems/properties";
import { VisionBlock } from "../../game/systems/properties/types";
import { locationSettingsState } from "../../game/systems/settings/location/state";
import { visionState } from "../../game/vision/state";
import { i18n } from "../../i18n";

import { getImageName } from "./scale";
import { MapImportError, type ImportedMap, type MapDoor, type MapPoint, type MapWall } from "./types";

const LOCATION_TIMEOUT = 30_000;
// Il faut cliquer sur le trait d'une porte pour l'ouvrir : il est plus épais que celui d'un mur
const DOOR_WIDTH = 8;

async function loadImage(src: string): Promise<HTMLImageElement> {
    const image = document.createElement("img");
    image.src = src;
    try {
        await image.decode();
    } catch {
        throw new MapImportError("no_image");
    }
    return image;
}

// Crée un lieu et attend qu'il soit chargé : les formes ajoutées avant seraient effacées par le chargement
async function openNewLocation(name: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
        let stop: (() => void) | undefined;
        const onLocation = (): void => {
            // Le serveur vide le plateau avant d'annoncer le lieu, puis envoie ses étages
            stop = watch(
                () => gameState.reactive.boardInitialized,
                (ready) => {
                    if (!ready) return;
                    clearTimeout(timer);
                    resolve();
                },
                { immediate: true, flush: "post" },
            );
        };
        const timer = setTimeout(() => {
            socket.off("Location.Set", onLocation);
            stop?.();
            reject(new MapImportError("location"));
        }, LOCATION_TIMEOUT);
        socket.once("Location.Set", onLocation);
        sendNewLocation(name);
    });
}

function addMapShape(shape: IShape, layer: LayerName): void {
    floorSystem
        .getLayer(floorState.currentFloor.value!, layer)!
        .addShape(shape, SyncMode.FULL_SYNC, InvalidationMode.NO);
}

function createLine(wall: MapWall, toGlobal: (p: MapPoint) => GlobalPoint, colour: Colour, blocks: boolean): Polygon {
    const points = wall.points.map((p) => toGlobal(p));
    const shape = new Polygon(
        points[0]!,
        points.slice(1),
        { openPolygon: true, lineWidth: [colour === Colour.Door ? DOOR_WIDTH : 2] },
        { strokeColour: [colour] },
    );
    propertiesSystem.setBlocksVision(shape.id, blocks ? wall.vision : VisionBlock.No, NO_SYNC, false);
    propertiesSystem.setBlocksMovement(shape.id, blocks && wall.movement, NO_SYNC, false);
    return shape;
}

function addDoor(door: MapDoor, toGlobal: (p: MapPoint) => GlobalPoint): void {
    const shape = createLine(door, toGlobal, Colour.Door, door.closed);
    propertiesSystem.setName(
        shape.id,
        i18n.global.t(door.secret ? "senechal.maps.secret_door" : "senechal.maps.door"),
        NO_SYNC,
    );
    // Une porte qui ne bloque que la vue (rideau) ou que le passage (grille) ne bascule que cela
    const seesThrough = door.vision === VisionBlock.No;
    doorSystem.importLate(
        shape.id,
        { enabled: true, options: { toggleMode: seesThrough ? "movement" : door.movement ? "both" : "vision" } },
        "load",
    );
    addMapShape(shape, LayerName.Lighting);
    // Le mode de bascule n'est pas envoyé avec la forme
    if (seesThrough || !door.movement)
        doorSystem.setToggleMode(shape.id, seesThrough ? "movement" : "vision", SERVER_SYNC);
}

function snap(value: number): number {
    return Math.round(value / DEFAULT_GRID_SIZE) * DEFAULT_GRID_SIZE;
}

/** Envoie l'image puis pose la carte, ses murs, ses portes et ses lumières. */
export async function placeMap(
    map: ImportedMap,
    image: File,
    options: { name: string; newLocation: boolean },
): Promise<void> {
    // L'image part en premier : en cas d'échec, aucun lieu vide n'est créé
    const files = new DataTransfer();
    files.items.add(new File([image], getImageName(map, image.name), { type: image.type }));
    const [entry] = await assetSystem.upload(files.files, {
        target: () => assetState.raw.root,
        newDirectories: [i18n.global.t("senechal.maps.folder")],
    });
    if (!entry?.asset) throw new MapImportError("upload");
    const { fileHash, id: assetId } = entry.asset;
    const element = await loadImage(getImageSrcFromHash(fileHash));

    if (options.newLocation) await openNewLocation(options.name);

    const width = map.columns * DEFAULT_GRID_SIZE;
    const height = map.rows * DEFAULT_GRID_SIZE;
    // Lieu actuel : au centre de l'écran, calé sur la grille
    const corner = options.newLocation
        ? { x: 0, y: 0 }
        : {
              x: snap(l2gx(window.innerWidth / 2) - width / 2),
              y: snap(l2gy(window.innerHeight / 2) - height / 2),
          };
    const origin = toGP(corner.x + map.offset.x * DEFAULT_GRID_SIZE, corner.y + map.offset.y * DEFAULT_GRID_SIZE);
    const toGlobal = (p: MapPoint): GlobalPoint =>
        toGP(origin.x + p.x * DEFAULT_GRID_SIZE, origin.y + p.y * DEFAULT_GRID_SIZE);

    const background = new Asset(element, origin, width, height, assetId, fileHash);
    propertiesSystem.setName(background.id, options.name, NO_SYNC);
    addMapShape(background, LayerName.Map);

    for (const wall of map.walls)
        addMapShape(createLine(wall, toGlobal, wall.movement ? Colour.Wall : Colour.Window, true), LayerName.Lighting);
    for (const door of map.doors) addDoor(door, toGlobal);

    const unitSize = locationSettingsState.raw.unitSize.value;
    for (const light of map.lights) {
        const shape = new Circle(toGlobal(light.position), DEFAULT_GRID_SIZE / 5);
        propertiesSystem.setIsInvisible(shape.id, true, NO_SYNC);
        propertiesSystem.setName(shape.id, i18n.global.t("senechal.maps.light"), NO_SYNC);
        auraSystem.add(
            shape.id,
            {
                uuid: generateAuraId(),
                active: light.active,
                visionSource: true,
                visible: true,
                name: i18n.global.t("senechal.maps.light"),
                value: light.bright * unitSize,
                dim: light.dim * unitSize,
                colour: tinycolor(light.colour).setAlpha(light.opacity).toRgbString(),
                borderColour: "rgba(0, 0, 0, 0)",
                angle: light.angle,
                direction: light.direction,
                floodLight: false,
            },
            NO_SYNC,
        );
        addMapShape(shape, LayerName.Tokens);
    }

    const floor = floorState.currentFloor.value!.id;
    visionState.recalculateVision(floor);
    visionState.recalculateMovement(floor);
    setCenterPosition(toGP(origin.x + width / 2, origin.y + height / 2));
    floorSystem.invalidateAllFloors();
}
