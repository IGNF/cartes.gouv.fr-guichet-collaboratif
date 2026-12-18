import DOMPurify from "dompurify";
import Feature from "ol/Feature";
import Geometry from "ol/geom/Geometry";
import MultiLineString from "ol/geom/MultiLineString";
import MultiPoint from "ol/geom/MultiPoint";
import MultiPolygon from "ol/geom/MultiPolygon";

import { CommunityGeoservice, FeatureTypeColumn } from "@/constants/communities/types";
import { normalizeColumnEnum } from "@/constants/communities/utils";
import { ImportAcceptedObject, ImportColumnMatch, ImportRejectedRow, ImportRejectReason, ImportValue, ParsedImportObject } from "@/constants/import";
import { validateColumnValue } from "@/constants/working-layer/utils/validateColumnValue";
import { isEmptyImportValue, parseDecimal } from "./values";

type GeometryFamily = "point" | "line" | "polygon";

const GEOMETRY_FAMILIES: Record<string, GeometryFamily> = {
    Point: "point",
    MultiPoint: "point",
    LineString: "line",
    MultiLineString: "line",
    Polygon: "polygon",
    MultiPolygon: "polygon",
};

/** Geometry family named by a column type ("MultiPolygon", "LineString"...), null for a generic geometry column */
const getColumnGeometryFamily = (columnType: string): GeometryFamily | null => {
    if (columnType.includes("polygon")) return "polygon";
    if (columnType.includes("line")) return "line";
    if (columnType.includes("point")) return "point";
    return null;
};

/**
 * Geometry accepted by the layer geometry column, null when its type does not fit.
 * A single geometry is kept for a multi column (only polygons and lines are promoted to multi when saved, a point stays single);
 * a multi geometry with one part becomes single for a single column.
 */
const conformGeometryToColumn = (geometry: Geometry, columnType: string | undefined): Geometry | null => {
    const geometryType = geometry.getType();
    const family = GEOMETRY_FAMILIES[geometryType];
    if (!family) return null;

    const normalizedColumnType = (columnType ?? "").toLowerCase();
    const columnFamily = getColumnGeometryFamily(normalizedColumnType);
    if (!columnFamily) return geometry;
    if (columnFamily !== family) return null;
    if (normalizedColumnType.startsWith("multi") || !geometryType.startsWith("Multi")) return geometry;

    let parts: Geometry[] = [];
    if (geometry instanceof MultiPoint) parts = geometry.getPoints();
    else if (geometry instanceof MultiLineString) parts = geometry.getLineStrings();
    else if (geometry instanceof MultiPolygon) parts = geometry.getPolygons();
    return parts.length === 1 ? parts[0] : null;
};

const stringifyValue = (value: unknown): string => (typeof value === "object" && value !== null ? JSON.stringify(value) : String(value));

// Values are plain text: markup is removed, its text content kept
const sanitizeText = (value: string): string => {
    if (!value.includes("<")) return value;
    const cleaned = DOMPurify.sanitize(value, { ALLOWED_TAGS: [], ALLOWED_ATTR: [], RETURN_DOM_FRAGMENT: true }) as unknown;
    return typeof cleaned === "string" ? cleaned : ((cleaned as DocumentFragment).textContent ?? "");
};

const TRUE_VALUES = ["true", "1", "oui", "yes"];
const FALSE_VALUES = ["false", "0", "non", "no"];

const pad = (value: number, length = 2) => String(value).padStart(length, "0");

/** "YYYY-MM-DD" for a date column, "YYYY-MM-DD HH:mm:ss" for a datetime column (format sent at save), null when not a valid date */
const parseDateValue = (raw: string, withTime: boolean): string | null => {
    const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?(?:Z|[+-]\d{2}:?\d{2})?$/.exec(raw);
    const french = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(raw);
    const parts = iso ? [iso[1], iso[2], iso[3], iso[4], iso[5], iso[6]] : french ? [french[3], french[2], french[1], french[4], french[5], french[6]] : null;
    if (!parts) return null;

    const [year, month, day, hours, minutes, seconds] = parts.map((part) => Number(part ?? 0));
    const date = new Date(Date.UTC(year, month - 1, day));
    const isValidDay = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    if (!isValidDay || hours > 23 || minutes > 59 || seconds > 59) return null;

    const dateText = `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
    return withTime ? `${dateText} ${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : dateText;
};

/** File value converted to the column type, undefined when it cannot be */
const coerceImportValue = (col: FeatureTypeColumn, raw: unknown): ImportValue | undefined => {
    if (isEmptyImportValue(raw)) return null;
    const text = typeof raw === "string" ? raw.trim() : stringifyValue(raw);

    switch (col.type.toLowerCase()) {
        case "integer":
            if (typeof raw === "number") return Number.isInteger(raw) ? raw : undefined;
            return /^[+-]?\d+(\.0*)?$/.test(text) ? Number(text) : undefined;
        case "double":
        case "float":
        case "number": {
            if (typeof raw === "number") return Number.isFinite(raw) ? raw : undefined;
            return parseDecimal(text) ?? undefined;
        }
        case "boolean":
            if (typeof raw === "boolean") return raw;
            if (TRUE_VALUES.includes(text.toLowerCase())) return true;
            if (FALSE_VALUES.includes(text.toLowerCase())) return false;
            return undefined;
        case "date":
        case "datetime":
            return parseDateValue(text, col.type.toLowerCase() === "datetime") ?? undefined;
        default:
            return sanitizeText(text);
    }
};

/** Value of a column for an object, or the reason it is rejected */
const getColumnValue = (col: FeatureTypeColumn, raw: unknown): { value: ImportValue } | { reason: ImportRejectReason } => {
    const coerced = coerceImportValue(col, raw);
    if (coerced === undefined) return { reason: ImportRejectReason.VALUE_TYPE };
    const value = coerced ?? col.default_value ?? null;

    const enumValues = normalizeColumnEnum(col.enum).filter((enumValue) => enumValue !== null);
    if (coerced !== null && enumValues.length > 0 && !enumValues.some((option) => String(option) === String(coerced))) {
        return { reason: ImportRejectReason.VALUE_ENUM };
    }

    const error = validateColumnValue(col, value);
    if (error) return { reason: error === "error_required" ? ImportRejectReason.VALUE_REQUIRED : ImportRejectReason.VALUE_CONSTRAINT };
    return { value };
};

type ImportValidationOutcome = { accepted: ImportAcceptedObject; reject?: undefined } | { reject: ImportRejectedRow; accepted?: undefined };

/** Checks one file object against the layer: geometry type, then each column (type, enum, field rules) */
export const validateImportedFeature = (object: ParsedImportObject, geoservice: CommunityGeoservice, matches: ImportColumnMatch[]): ImportValidationOutcome => {
    const { index, geometry, properties } = object;
    if (!geometry) return { reject: { index, reason: ImportRejectReason.GEOMETRY_MISSING } };

    const geometryColumn = geoservice.columns.find((col) => col.name === geoservice.geometryName);
    const conformedGeometry = conformGeometryToColumn(geometry, geometryColumn?.type);
    if (!conformedGeometry) return { reject: { index, reason: ImportRejectReason.GEOMETRY_TYPE, value: geometry.getType() } };

    const fileColumnByLayerColumn = new Map(matches.filter((match) => match.layerColumn).map((match) => [match.layerColumn as string, match.fileColumn]));
    const values: Record<string, ImportValue> = {};

    for (const col of geoservice.columns) {
        if (col.crs || col.name === geoservice.idName) continue;
        const fileColumn = fileColumnByLayerColumn.get(col.name);
        const raw = fileColumn === undefined ? undefined : properties[fileColumn];

        const result = getColumnValue(col, raw);
        if ("reason" in result) {
            return { reject: { index, reason: result.reason, column: col.name, value: isEmptyImportValue(raw) ? undefined : stringifyValue(raw) } };
        }
        values[col.name] = result.value;
    }

    return { accepted: { feature: new Feature(conformedGeometry), values } };
};
