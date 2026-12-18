import { CommunityGeoservice, FeatureTypeColumn } from "@/constants/communities/types";
import { ImportColumnMatch } from "@/constants/import";
import { isEmptyImportValue } from "./values";

/** Lowercase, without accents, spaces and dashes turned into underscores */
export const normalizeColumnName = (name: string): string =>
    name
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[\s-]+/g, "_");

/** Layer columns a file can fill: not the geometry, not the identifier (set by the application), not read-only, not a document */
const getImportableColumns = (geoservice: CommunityGeoservice): FeatureTypeColumn[] =>
    geoservice.columns.filter((col) => !col.crs && col.name !== geoservice.idName && !col.read_only && col.type.toLowerCase() !== "document");

export const matchColumns = (fileColumns: string[], geoservice: CommunityGeoservice): ImportColumnMatch[] => {
    const layerColumnsByName = new Map(getImportableColumns(geoservice).map((col) => [normalizeColumnName(col.name), col.name]));
    const usedLayerColumns = new Set<string>();

    return fileColumns.map((fileColumn) => {
        const layerColumn = layerColumnsByName.get(normalizeColumnName(fileColumn)) ?? null;
        // Two file columns with the same normalized name: only the first one is used
        if (!layerColumn || usedLayerColumns.has(layerColumn)) return { fileColumn, layerColumn: null };
        usedLayerColumns.add(layerColumn);
        return { fileColumn, layerColumn };
    });
};

/** Columns that need a value, are not automatic, have no default value and are not filled by the file */
export const getMissingRequiredColumns = (geoservice: CommunityGeoservice, matches: ImportColumnMatch[]): string[] => {
    const matched = new Set(matches.map((match) => match.layerColumn));
    return geoservice.columns
        .filter((col) => !col.crs && col.name !== geoservice.idName && !col.automatic)
        .filter((col) => (col.required || !col.nullable) && isEmptyImportValue(col.default_value) && !matched.has(col.name))
        .map((col) => col.name);
};
