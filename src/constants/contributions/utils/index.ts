import {
    EDITING_ORIGINAL_FEATURE_PROPERTY,
    FEATURE_TYPE_DATA_PROPERTY,
    FEATURE_TYPE_EDITING_PROPERTY,
    FEATURE_TYPE_GEOSERVICE_PROPERTY,
    FEATURE_TYPE_NEW_Z_COOD,
    FEATURE_TYPE_SELECTED_PROPERTY,
} from "@/constants";
import { CommunityGeoservice, ObjectProps, OperatorType } from "@/constants/communities/types";
import { getWebGLValidProperties } from "@/constants/communities/utils";
import { Feature, Map } from "ol";
import { Contribution, ContributionType } from "../types";
import { Group, GroupOperator, GroupSearch, Rule, RuleSearch } from "@/constants/savedSearches/types";
import { Interaction } from "ol/interaction";
import VectorSource from "ol/source/Vector";
import { CoordinateType, GeometryFeatueParams } from "@/constants/reports/types";
import { Coordinate } from "ol/coordinate";
import { Geometry, LineString, MultiLineString, MultiPoint, MultiPolygon, Polygon } from "ol/geom";

export const addFeatureProperties = (feat: Feature, geoservice: CommunityGeoservice | undefined, contributions: Contribution[]) => {
    const featureTypeData: ObjectProps = {};
    geoservice?.columns.forEach((col) => {
        featureTypeData[col.name] = col.default_value;
    });
    featureTypeData[`${geoservice?.idName}`] = contributions.length + 1;
    const validProperties: ObjectProps = getWebGLValidProperties(featureTypeData);
    const properties = validProperties;
    properties[FEATURE_TYPE_GEOSERVICE_PROPERTY] = geoservice;
    properties[FEATURE_TYPE_DATA_PROPERTY] = featureTypeData;
    properties["featureType"] = geoservice?.featureType;
    feat.setProperties(properties);
};

export const removeInteractionFromMap = (type: string | null, map: Map) => {
    if (!type) return;
    const mapInteractions = map?.getInteractions().getArray();
    mapInteractions.forEach((inter) => {
        if (inter.get("type") === type) {
            map?.removeInteraction(inter);
        }
    });
};

export const addInteractionToMap = (interaction: Interaction | null, map: Map) => {
    if (interaction) {
        const interExist = map
            ?.getInteractions()
            .getArray()
            .find((inter) => inter.get("type") === interaction.get("type"));
        if (!interExist) map?.addInteraction(interaction);
    }
};

export const resetContributionToMap = (map: Map, contr: Contribution) => {
    const featLayerSource = map
        ?.getAllLayers()
        .find((l) => l.get("name") === contr.layer)
        ?.getSource() as VectorSource;

    contr.feature.unset(FEATURE_TYPE_SELECTED_PROPERTY);
    contr.initialFeature?.unset(FEATURE_TYPE_SELECTED_PROPERTY);
    contr.feature.unset(FEATURE_TYPE_EDITING_PROPERTY);
    contr.initialFeature?.unset(FEATURE_TYPE_EDITING_PROPERTY);

    if (featLayerSource) {
        switch (contr.type) {
            case ContributionType.CREATE:
                if (featLayerSource.hasFeature(contr.feature)) featLayerSource.removeFeature(contr.feature);
                break;
            case ContributionType.MODIFY:
                if (featLayerSource.hasFeature(contr.feature)) featLayerSource.removeFeature(contr.feature);
                if (!featLayerSource.hasFeature(contr.initialFeature)) featLayerSource.addFeature(contr.initialFeature);
                break;
            case ContributionType.DELETE:
                if (!featLayerSource.hasFeature(contr.initialFeature)) featLayerSource.addFeature(contr.initialFeature);
                break;
        }
    }
};

/** Identifier of the feature on the backend (value of the `idName` column of its geoservice), undefined when unknown */
export const getFeatureBackendId = (feature: Feature): unknown => {
    const geoservice = feature.get(FEATURE_TYPE_GEOSERVICE_PROPERTY) as CommunityGeoservice | undefined;
    const data = feature.get(FEATURE_TYPE_DATA_PROPERTY) as Record<string, unknown> | undefined;
    return geoservice?.idName && data ? data[geoservice.idName] : undefined;
};

/** Working layer feature behind a geometry editing proxy (or the feature itself when it is not a proxy) */
export const getEditedFeature = (feature: Feature): Feature => (feature.get(EDITING_ORIGINAL_FEATURE_PROPERTY) as Feature | undefined) ?? feature;

export const restoreFeature = (feature: Feature, initialFeature: Feature) => {
    const initialProperties = initialFeature.getProperties();
    feature.getKeys().forEach((key) => {
        if (!(key in initialProperties)) feature.unset(key, true);
    });
    feature.setProperties(initialProperties);
    feature.changed();
};

export const setFeatNewCoords = (feat: Feature, initialFeature?: Feature) => {
    type NestedCoordinates = number[] | NestedCoordinates[];

    const geometry = feat.getGeometry() as GeometryFeatueParams;
    const initialGeometry = initialFeature?.getGeometry() as GeometryFeatueParams;
    if (!geometry) return;

    const initialZByPosition = new globalThis.Map<string, number>();
    const collectInitialZ = (coordinates: NestedCoordinates) => {
        if (coordinates.length === 0) return;
        if (typeof coordinates[0] === "number") {
            const coordinate = coordinates as number[];
            if (coordinate.length >= 3) initialZByPosition.set(`${coordinate[0]}:${coordinate[1]}`, coordinate[2]);
            return;
        }
        (coordinates as NestedCoordinates[]).forEach(collectInitialZ);
    };

    if (initialGeometry) collectInitialZ(initialGeometry.getCoordinates() as NestedCoordinates);

    let hasMissingZ = false;
    const addMissingZ = (coordinates: NestedCoordinates): NestedCoordinates => {
        if (coordinates.length === 0) return coordinates;
        if (typeof coordinates[0] === "number") {
            const coordinate = coordinates as number[];
            if (coordinate.length >= 3) return coordinate;

            hasMissingZ = true;
            return [...coordinate, initialZByPosition.get(`${coordinate[0]}:${coordinate[1]}`) ?? FEATURE_TYPE_NEW_Z_COOD];
        }
        return (coordinates as NestedCoordinates[]).map(addMissingZ);
    };

    const coordinates = addMissingZ(geometry.getCoordinates() as NestedCoordinates);
    if (hasMissingZ) geometry.setCoordinates(coordinates as CoordinateType);
};

// Tells whether the geometry is made of several parts (a multi geometry holding a single part is not)
export const isMultiPartGeometry = (geometry: Geometry | null | undefined): boolean =>
    (geometry instanceof MultiPolygon || geometry instanceof MultiLineString || geometry instanceof MultiPoint) && geometry.getCoordinates().length > 1;

// Vertices of a line: a LineString, or a MultiLineString made of a single part
export const getSingleLineCoordinates = (geometry: Geometry | null | undefined): Coordinate[] | null => {
    if (geometry instanceof LineString) return geometry.getCoordinates();
    if (geometry instanceof MultiLineString && !isMultiPartGeometry(geometry)) return geometry.getCoordinates()[0] ?? null;
    return null;
};

// Same for rings
export const getSinglePolygonCoordinates = (geometry: Geometry | null | undefined): Coordinate[][] | null => {
    if (geometry instanceof Polygon) return geometry.getCoordinates();
    if (geometry instanceof MultiPolygon && !isMultiPartGeometry(geometry)) return geometry.getCoordinates()[0] ?? null;
    return null;
};

export const isPointOnSegment = (A: Coordinate, B: Coordinate, P: Coordinate) => {
    const cross = (P[1] - A[1]) * (B[0] - A[0]) - (P[0] - A[0]) * (B[1] - A[1]);
    if (Math.abs(cross) > 1e-8) return false;

    const dot = (P[0] - A[0]) * (B[0] - A[0]) + (P[1] - A[1]) * (B[1] - A[1]);
    if (dot < 0) return false;

    const squaredLenAB = (B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2;
    if (dot > squaredLenAB) return false;

    return true;
};

export const uuid = () => crypto.randomUUID();

export const createRule = (): Rule => ({
    id: uuid(),
    field: "-1",
    ruleOperator: OperatorType.in,
    values: [],
});

export const createGroup = (): Group => ({
    id: uuid(),
    operator: GroupOperator.ET,
    rules: [],
});

export const getRules = (root: Group): GroupSearch => {
    const rules = {
        groupOp: root.operator,
        rules: root.rules.map((rule: Group | Rule): GroupSearch | RuleSearch => {
            if ("operator" in rule) {
                return getRules(rule);
            }
            return { name: rule.field, operator: rule.ruleOperator, value: rule.values };
        }),
    };
    return rules;
};

export const areEqual = (current: unknown, initial: unknown) => {
    if ((current === null || current === undefined || current === "") && (initial === null || initial === undefined || initial === "")) {
        return true;
    }

    return (
        Object.is(current, initial) ||
        (typeof current === "object" &&
            current !== null &&
            typeof initial === "object" &&
            initial !== null &&
            JSON.stringify(current) === JSON.stringify(initial))
    );
};

/**
 * Tells whether applying the attribute form values to the feature would actually change its attributes.
 * - Automatic columns are ignored: the form recomputes them each time it is opened, this is not a user change.
 * - The form displays an empty attribute with the column default value, so getting this default value back is not a change.
 */
export const hasFeatureDataChanged = (feat: Feature, newData: Record<string, unknown>) => {
    const geoservice = feat.get(FEATURE_TYPE_GEOSERVICE_PROPERTY) as CommunityGeoservice | undefined;
    const featData = (feat.get(FEATURE_TYPE_DATA_PROPERTY) ?? {}) as Record<string, unknown>;

    return Object.entries(newData).some(([key, value]) => {
        const column = geoservice?.columns.find((col) => col.name === key);

        const currentValue = featData[key];
        if (areEqual(value, currentValue)) return false;

        const isCurrentEmpty = currentValue === null || currentValue === undefined || currentValue === "";
        return !(isCurrentEmpty && column && areEqual(value, column.default_value));
    });
};
