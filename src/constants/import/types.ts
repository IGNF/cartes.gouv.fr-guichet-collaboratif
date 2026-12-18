import Feature from "ol/Feature";
import Geometry from "ol/geom/Geometry";

export enum ImportFormat {
    GEOJSON = "geojson",
    CSV = "csv",
}

export enum ImportBlockingError {
    UNSUPPORTED_FORMAT = "unsupported_format",
    FILE_TOO_LARGE = "file_too_large",
    UNREADABLE = "unreadable",
    NO_GEOMETRY_COLUMN = "no_geometry_column",
    WKB_UNSUPPORTED = "wkb_unsupported",
    TOO_MANY_FEATURES = "too_many_features",
    UNAVAILABLE = "unavailable",
}

export class ImportFileError extends Error {
    code: ImportBlockingError;

    constructor(code: ImportBlockingError) {
        super(code);
        this.code = code;
    }
}

export enum ImportRejectReason {
    GEOMETRY_MISSING = "geometry_missing",
    GEOMETRY_TYPE = "geometry_type",
    NOT_AUTHORISED = "not_authorised",
    VALUE_REQUIRED = "value_required",
    VALUE_TYPE = "value_type",
    VALUE_ENUM = "value_enum",
    VALUE_CONSTRAINT = "value_constraint",
}

/** index based on row position (minus header) */
export interface ImportRejectedRow {
    index: number;
    reason: ImportRejectReason;
    column?: string;
    value?: string;
}

export interface ImportColumnMatch {
    fileColumn: string;
    layerColumn: string | null;
}

export type ImportValue = string | number | boolean | null;

/** Accepted object: geometry in the map projection, validated value of every column (except geom/id) */
export interface ImportAcceptedObject {
    feature: Feature;
    values: Record<string, ImportValue>;
}

export interface ImportResult {
    fileName: string;
    accepted: ImportAcceptedObject[];
    rejected: ImportRejectedRow[];
    matches: ImportColumnMatch[];
    missingRequired: string[];
}

export interface ParsedImportObject {
    index: number;
    geometry: Geometry | null;
    properties: Record<string, unknown>;
}

export interface ParsedImportFile {
    columns: string[];
    objects: ParsedImportObject[];
}

/** CRS declared by a file: name as written, code its normalized code
 * null if not referenced by OL */
export interface ImportDeclaredCrs {
    name: string;
    code: string | null;
}

/** CSV geometry: one WKT / GeoJSON text column, or a longitude and a latitude column */
export type ImportCsvGeometrySource = { column: string } | { lonColumn: string; latColumn: string };

/** File content checked without a CRS, kept until the objects are read in the chosen CRS */
export type InspectedImportFile = { fileName: string; declaredCrs: ImportDeclaredCrs | null } & (
    | { format: ImportFormat.GEOJSON; rawFeatures: unknown[] }
    | { format: ImportFormat.CSV; columns: string[]; rows: Record<string, string>[]; geometrySource: ImportCsvGeometrySource }
);
