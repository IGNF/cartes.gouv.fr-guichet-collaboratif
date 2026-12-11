import { Feature } from "ol";
import { Coordinate } from "ol/coordinate";
import { Geometry, LineString, MultiLineString, MultiPoint, MultiPolygon, Point, Polygon } from "ol/geom";
import { ProjectionLike, toLonLat } from "ol/proj";
import { getDistance } from "ol/sphere";
import { Fill, Stroke, Style } from "ol/style";

import { FEATURE_TYPE_DATA_PROPERTY, FEATURE_TYPE_FINGERPRINT_COLUMN, FEATURE_TYPE_GEOSERVICE_PROPERTY, SKETCH_ATTRIBUTES_PROPERTY } from "@/constants";
import { CommunityGeoservice } from "@/constants/communities/types";
import { getReportMainPointStyle, getSketchPointStyle } from "@/constants/utils";

export type SketchAttributes = Record<string, string>;

export interface SketchObjectStyles {
    strokeColor: string;
    strokeWidth: number;
    polyStrokeColor: string;
    polyStrokeWidth: number;
    polyFillColor: string;
}

type SimpleSketchGeometry = Point | LineString | MultiLineString | Polygon | MultiPolygon;

export const isWorkingLayerObject = (feature: Feature | null | undefined): feature is Feature => !!feature?.get(FEATURE_TYPE_GEOSERVICE_PROPERTY);

// Try to find minimal attributes to keep along sketch and so identify them
export const getObjectSketchAttributes = (feature: Feature): SketchAttributes => {
    const data = feature.get(FEATURE_TYPE_DATA_PROPERTY) as Record<string, unknown> | undefined;
    if (!data || typeof data !== "object") return {};

    const geoservice = feature.get(FEATURE_TYPE_GEOSERVICE_PROPERTY) as CommunityGeoservice | undefined;
    const ignoredKeys = new Set<string>([FEATURE_TYPE_FINGERPRINT_COLUMN]);
    if (geoservice?.geometryName) ignoredKeys.add(geoservice.geometryName);
    // "id" is a copy of the identifier column added when the feature is loaded
    if (geoservice?.idName && geoservice.idName !== "id" && geoservice.idName in data) ignoredKeys.add("id");

    const declaredColumns = geoservice?.columns?.length ? new Set(geoservice.columns.filter((col) => !col.crs).map((col) => col.name)) : null;

    const attributes: SketchAttributes = {};
    Object.entries(data).forEach(([key, value]) => {
        if (ignoredKeys.has(key) || (declaredColumns && !declaredColumns.has(key))) return;
        if (typeof value === "string" && value !== "") attributes[key] = value;
        else if ((typeof value === "number" && Number.isFinite(value)) || typeof value === "boolean") attributes[key] = String(value);
    });
    return attributes;
};

export const getSketchAttributes = (feature: Feature): SketchAttributes | undefined => {
    const attributes = feature.get(SKETCH_ATTRIBUTES_PROPERTY) as SketchAttributes | undefined;
    return attributes && Object.keys(attributes).length > 0 ? attributes : undefined;
};

const removeAltitude = (coordinates: unknown): unknown => {
    if (!Array.isArray(coordinates)) return coordinates;
    if (coordinates.length === 0 || typeof coordinates[0] !== "number") return coordinates.map(removeAltitude);
    return coordinates.slice(0, 2);
};

const cloneGeometry2D = <T extends SimpleSketchGeometry | MultiPoint>(geometry: T): T => {
    const clone = geometry.clone() as T;
    (clone as unknown as { setCoordinates: (coordinates: unknown, layout: "XY") => void }).setCoordinates(removeAltitude(geometry.getCoordinates()), "XY");
    return clone;
};

const getSketchGeometries = (geometry: Geometry | undefined): SimpleSketchGeometry[] => {
    if (geometry instanceof MultiPoint) {
        return cloneGeometry2D(geometry).getPoints();
    }
    if (
        geometry instanceof Point ||
        geometry instanceof LineString ||
        geometry instanceof MultiLineString ||
        geometry instanceof Polygon ||
        geometry instanceof MultiPolygon
    ) {
        return [cloneGeometry2D(geometry)];
    }
    return [];
};

const getSketchObjectStyle = (geometry: SimpleSketchGeometry, styles: SketchObjectStyles): Style => {
    if (geometry instanceof Point) return getSketchPointStyle();
    if (geometry instanceof LineString || geometry instanceof MultiLineString) {
        return new Style({ stroke: new Stroke({ color: styles.strokeColor, width: styles.strokeWidth }) });
    }
    return new Style({
        fill: new Fill({ color: styles.polyFillColor }),
        stroke: new Stroke({ color: styles.polyStrokeColor, width: styles.polyStrokeWidth }),
    });
};

// Copies of a working-layer object (geom + attributes) to add to the sketch of a new report
export const createSketchFeaturesFromObject = (object: Feature, styles: SketchObjectStyles): Feature[] => {
    const attributes = getObjectSketchAttributes(object);

    return getSketchGeometries(object.getGeometry()).map((geometry) => {
        const feature = new Feature({ geometry, new: true });
        if (Object.keys(attributes).length > 0) feature.set(SKETCH_ATTRIBUTES_PROPERTY, { ...attributes });
        feature.setStyle(getSketchObjectStyle(geometry, styles));
        return feature;
    });
};

// Point of report
export const createReportMainFeature = (coordinate: Coordinate): Feature => {
    const feature = new Feature({ geometry: new Point(coordinate.slice(0, 2)), new: true, main: true });
    feature.setStyle(getReportMainPointStyle());
    return feature;
};

export const getDistanceToObjects = (coordinate: Coordinate, objects: Feature[], projection: ProjectionLike): number | undefined => {
    const position = toLonLat(coordinate.slice(0, 2), projection);
    let minDistance: number | undefined;

    objects.forEach((object) => {
        const geometry = object.getGeometry();
        if (!geometry) return;
        const distance = geometry.intersectsCoordinate(coordinate)
            ? 0
            : getDistance(position, toLonLat(geometry.getClosestPoint(coordinate).slice(0, 2), projection));
        if (minDistance === undefined || distance < minDistance) minDistance = distance;
    });

    return minDistance;
};
