export * from "./types";

export const IMPORT_MAX_FILE_SIZE_MB = 5;
export const IMPORT_MAX_FEATURES = 1000;
export const IMPORT_ACCEPTED_EXTENSIONS = [".geojson", ".json", ".csv"];
export const IMPORT_DEFAULT_CRS = "EPSG:2154";

// CSV geometry column names (case-insensitive), from the Géoplateforme delivery specification
export const IMPORT_CSV_GEOMETRY_COLUMNS = ["wkt", "geom", "the_geom", "json"];
export const IMPORT_CSV_WKB_COLUMN = "wkb";
export const IMPORT_CSV_LONGITUDE_COLUMNS = ["lon", "x", "longitude"];
export const IMPORT_CSV_LATITUDE_COLUMNS = ["lat", "y", "latitude"];
