import GeoJSON from "ol/format/GeoJSON";
import WKT from "ol/format/WKT";
import Geometry from "ol/geom/Geometry";
import Point from "ol/geom/Point";
import { get as getProjection } from "ol/proj";

import {
    IMPORT_ACCEPTED_EXTENSIONS,
    IMPORT_CSV_GEOMETRY_COLUMNS,
    IMPORT_CSV_LATITUDE_COLUMNS,
    IMPORT_CSV_LONGITUDE_COLUMNS,
    IMPORT_CSV_WKB_COLUMN,
    IMPORT_MAX_FEATURES,
    IMPORT_MAX_FILE_SIZE_MB,
    ImportBlockingError,
    ImportCsvGeometrySource,
    ImportDeclaredCrs,
    ImportFileError,
    ImportFormat,
    InspectedImportFile,
    ParsedImportFile,
    ParsedImportObject,
} from "@/constants/import";
import { normalizeCrsName } from "./crs";
import { normalizeColumnName } from "./matchColumns";
import { parseCsv } from "./parseCsv";
import { parseDecimal } from "./values";

interface ProjectionOptions {
    dataProjection: string;
    featureProjection: string;
}

const geoJSONFormat = new GeoJSON();
const wktFormat = new WKT();

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const getImportFileExtension = (fileName: string): string => {
    const dotIndex = fileName.lastIndexOf(".");
    return dotIndex === -1 ? "" : fileName.slice(dotIndex).toLowerCase();
};

const getImportFormat = (fileName: string): ImportFormat | null => {
    const extension = getImportFileExtension(fileName);
    if (!IMPORT_ACCEPTED_EXTENSIONS.includes(extension)) return null;
    return extension === ".csv" ? ImportFormat.CSV : ImportFormat.GEOJSON;
};

/** Checks done before reading the file content */
const checkImportFile = (file: File): ImportFormat => {
    const format = getImportFormat(file.name);
    if (!format) throw new ImportFileError(ImportBlockingError.UNSUPPORTED_FORMAT);
    if (file.size > IMPORT_MAX_FILE_SIZE_MB * 1024 * 1024) throw new ImportFileError(ImportBlockingError.FILE_TOO_LARGE);
    return format;
};

const checkObjectCount = (count: number) => {
    if (count === 0) throw new ImportFileError(ImportBlockingError.UNREADABLE);
    if (count > IMPORT_MAX_FEATURES) throw new ImportFileError(ImportBlockingError.TOO_MANY_FEATURES);
};

/** CRS declared by the legacy GeoJSON crs member */
const getGeoJSONDeclaredCrs = (json: Record<string, unknown>): ImportDeclaredCrs | null => {
    if (!isRecord(json.crs) || !isRecord(json.crs.properties)) return null;
    const name = json.crs.properties.name;
    if ((typeof name !== "string" || !name.trim()) && typeof name !== "number") return null;
    return { name: String(name).trim(), code: normalizeCrsName(name) };
};

const inspectGeoJSON = (text: string, fileName: string): InspectedImportFile => {
    let json: unknown;
    try {
        json = JSON.parse(text);
    } catch {
        throw new ImportFileError(ImportBlockingError.UNREADABLE);
    }
    if (!isRecord(json)) throw new ImportFileError(ImportBlockingError.UNREADABLE);

    let rawFeatures: unknown[];
    if (json.type === "FeatureCollection" && Array.isArray(json.features)) rawFeatures = json.features;
    else if (json.type === "Feature") rawFeatures = [json];
    else throw new ImportFileError(ImportBlockingError.UNREADABLE);

    checkObjectCount(rawFeatures.length);
    return { fileName, format: ImportFormat.GEOJSON, declaredCrs: getGeoJSONDeclaredCrs(json), rawFeatures };
};

const readGeoJSONObjects = (rawFeatures: unknown[], options: ProjectionOptions): ParsedImportFile => {
    const columns = new Set<string>();
    const objects = rawFeatures.map((rawFeature, i): ParsedImportObject => {
        const properties = isRecord(rawFeature) && isRecord(rawFeature.properties) ? rawFeature.properties : {};
        Object.keys(properties).forEach((key) => columns.add(key));

        let geometry: Geometry | null = null;
        if (isRecord(rawFeature) && isRecord(rawFeature.geometry)) {
            try {
                geometry = geoJSONFormat.readGeometry(rawFeature.geometry, options);
            } catch {
                geometry = null;
            }
        }
        return { index: i + 1, geometry, properties };
    });

    return { columns: [...columns], objects };
};

// Geometry written as WKT (EWKT "SRID=x;" prefix ignored) or as a GeoJSON geometry
const readGeometryText = (text: string | undefined, options: ProjectionOptions): Geometry | null => {
    const trimmed = (text ?? "").trim();
    if (!trimmed) return null;
    try {
        if (trimmed.startsWith("{")) return geoJSONFormat.readGeometry(JSON.parse(trimmed), options);
        return wktFormat.readGeometry(trimmed.replace(/^SRID=\d+;/i, ""), options);
    } catch {
        return null;
    }
};

const looksLikeHexWkb = (values: (string | undefined)[]): boolean => {
    const filled = values.map((value) => (value ?? "").trim()).filter(Boolean);
    return filled.length > 0 && filled.every((value) => value.length >= 18 && /^[0-9a-f]+$/i.test(value));
};

/** Geometry columns of a CSV file and the header fields they use */
const findCsvGeometrySource = (
    fields: string[],
    rows: Record<string, string>[],
    layerGeometryName?: string
): { geometrySource: ImportCsvGeometrySource; geometryFields: string[] } => {
    const findField = (names: string[]) => names.map((name) => fields.find((field) => field.toLowerCase() === name)).find(Boolean);

    const geometryField =
        findField(IMPORT_CSV_GEOMETRY_COLUMNS) ??
        (layerGeometryName ? fields.find((field) => normalizeColumnName(field) === normalizeColumnName(layerGeometryName)) : undefined);
    const wkbField = findField([IMPORT_CSV_WKB_COLUMN]);
    const ignoredFields = wkbField ? [wkbField] : [];
    if (geometryField) {
        if (looksLikeHexWkb(rows.map((row) => row[geometryField]))) throw new ImportFileError(ImportBlockingError.WKB_UNSUPPORTED);
        return { geometrySource: { column: geometryField }, geometryFields: [geometryField, ...ignoredFields] };
    }

    const lonField = findField(IMPORT_CSV_LONGITUDE_COLUMNS);
    const latField = findField(IMPORT_CSV_LATITUDE_COLUMNS);
    if (lonField && latField) {
        return { geometrySource: { lonColumn: lonField, latColumn: latField }, geometryFields: [lonField, latField, ...ignoredFields] };
    }

    throw new ImportFileError(wkbField ? ImportBlockingError.WKB_UNSUPPORTED : ImportBlockingError.NO_GEOMETRY_COLUMN);
};

const inspectCSV = (text: string, fileName: string, layerGeometryName?: string): InspectedImportFile => {
    const { fields: allFields, rows } = parseCsv(text);
    const fields = allFields.filter(Boolean);
    if (fields.length === 0) throw new ImportFileError(ImportBlockingError.UNREADABLE);

    const { geometrySource, geometryFields } = findCsvGeometrySource(fields, rows, layerGeometryName);
    checkObjectCount(rows.length);

    const columns = fields.filter((field) => !geometryFields.includes(field));
    return { fileName, format: ImportFormat.CSV, declaredCrs: null, columns, rows, geometrySource };
};

const readCsvGeometry = (row: Record<string, string>, source: ImportCsvGeometrySource, options: ProjectionOptions): Geometry | null => {
    if ("column" in source) return readGeometryText(row[source.column], options);
    const lon = parseDecimal(row[source.lonColumn]);
    const lat = parseDecimal(row[source.latColumn]);
    if (lon === null || lat === null) return null;
    return new Point([lon, lat]).transform(options.dataProjection, options.featureProjection);
};

/** UTF-8 text, or Windows-1252 when the bytes are not valid UTF-8 (CSV saved by Excel in French) */
const decodeText = (buffer: ArrayBuffer): string => {
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
    } catch {
        return new TextDecoder("windows-1252").decode(buffer);
    }
};

/**
 * Checks and reads a file without reprojecting it: format, size, content, object count, CSV geometry columns, declared CRS.
 * Throws ImportFileError for blocking errors. `layerGeometryName`: also accepted as the CSV geometry column.
 */
export const inspectImportFile = async (file: File, layerGeometryName?: string): Promise<InspectedImportFile> => {
    const format = checkImportFile(file);

    let text: string;
    try {
        text = decodeText(await file.arrayBuffer());
    } catch {
        throw new ImportFileError(ImportBlockingError.UNREADABLE);
    }
    if (!text.replace(/^\uFEFF/, "").trim()) throw new ImportFileError(ImportBlockingError.UNREADABLE);

    return format === ImportFormat.CSV ? inspectCSV(text, file.name, layerGeometryName) : inspectGeoJSON(text, file.name);
};

/** Objects of an inspected file, geometries reprojected from `crs` to `mapProjection`. Throws ImportFileError when `crs` is unknown. */
export const readImportedObjects = (inspected: InspectedImportFile, crs: string, mapProjection: string): ParsedImportFile => {
    if (!getProjection(crs)) throw new ImportFileError(ImportBlockingError.UNREADABLE);
    const options = { dataProjection: crs, featureProjection: mapProjection };
    if (inspected.format === ImportFormat.GEOJSON) return readGeoJSONObjects(inspected.rawFeatures, options);

    const { columns, rows, geometrySource } = inspected;
    const objects = rows.map((row, i): ParsedImportObject => {
        const properties: Record<string, unknown> = {};
        columns.forEach((column) => {
            properties[column] = row[column];
        });
        return { index: i + 1, geometry: readCsvGeometry(row, geometrySource, options), properties };
    });
    return { columns, objects };
};
