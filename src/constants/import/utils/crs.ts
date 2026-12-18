import { equivalent, get as getProjection } from "ol/proj";

import { IMPORT_DEFAULT_CRS } from "@/constants/import";
import { DEFINED_PROJECTION_CODES, haveSameDefinition } from "@/constants/projectionsToDefine";

const CANONICAL_CRS_CODES = ["EPSG:4326", "EPSG:3857"];

/**
 * "EPSG:xxxx" code of a CRS name
 * null when not known by OpenLayers
 */
export const normalizeCrsName = (name: unknown): string | null => {
    if (typeof name !== "string" && typeof name !== "number") return null;
    const trimmed = String(name).trim();
    if (/CRS:?84$/i.test(trimmed)) return "EPSG:4326";
    const epsgMatch = /^(\d+)$|EPSG:{1,2}(?:[\d.]*:)?(\d+)$|^https?:\/\/www\.opengis\.net\/def\/crs\/EPSG\/[^/]+\/(\d+)$/i.exec(trimmed);
    const projection = getProjection(epsgMatch ? `EPSG:${epsgMatch[1] ?? epsgMatch[2] ?? epsgMatch[3]}` : trimmed);
    if (!projection) return null;
    return CANONICAL_CRS_CODES.find((code) => equivalent(projection, getProjection(code)!)) ?? projection.getCode();
};

/** True when both CRS are known by OpenLayers and coordinates need no conversion between them */
export const areEquivalentCrs = (a: string, b: string): boolean => {
    const projectionA = getProjection(a);
    const projectionB = getProjection(b);
    if (!projectionA || !projectionB) return false;
    return equivalent(projectionA, projectionB) || haveSameDefinition(a, b);
};

/** CRS a file can be read in, one code per system: the layer's own code wins over an equivalent one */
export const getImportCrsOptions = (layerCrs: string | null): string[] => {
    const options: string[] = [];
    [IMPORT_DEFAULT_CRS, "EPSG:4326", "EPSG:3857", layerCrs, ...DEFINED_PROJECTION_CODES].forEach((code) => {
        if (!code || !normalizeCrsName(code)) return;
        const index = options.findIndex((option) => areEquivalentCrs(option, code));
        if (index === -1) options.push(code);
        else if (code === layerCrs) options[index] = code;
    });
    return options;
};
