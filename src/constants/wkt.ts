export type WKTGeometryType = "Point" | "LineString" | "Polygon" | "MultiPoint" | "MultiLineString" | "MultiPolygon";

export type WKTCoordinates = number[] | number[][] | number[][][] | number[][][][];

export interface ParsedWKTGeometry {
    type: WKTGeometryType;
    coordinates: WKTCoordinates;
}

type NestedCoordinates = number[] | NestedCoordinates[];

const WKT_GEOMETRY_TYPES: Record<string, WKTGeometryType> = {
    POINT: "Point",
    LINESTRING: "LineString",
    POLYGON: "Polygon",
    MULTIPOINT: "MultiPoint",
    MULTILINESTRING: "MultiLineString",
    MULTILINE: "MultiLineString",
    MULTIPOLYGON: "MultiPolygon",
};

// Optional EWKT "SRID=...;" prefix, geometry type, optional dimension token, then the coordinates (or EMPTY)
const WKT_REGEXP =
    /^\s*(?:SRID\s*=\s*\d+\s*;)?\s*(MULTIPOLYGON|MULTILINESTRING|MULTILINE|MULTIPOINT|POLYGON|LINESTRING|POINT)\s*(?:ZM|Z|M)?\s*(EMPTY|\(.*\))\s*$/is;

const splitTopLevel = (text: string): string[] | null => {
    const parts: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === "(") depth++;
        else if (char === ")") depth--;
        else if (char === "," && depth === 0) {
            parts.push(text.slice(start, i));
            start = i + 1;
        }
        if (depth < 0) return null;
    }
    if (depth !== 0) return null;
    parts.push(text.slice(start));
    return parts;
};

// Parses the content of a pair of parentheses: a list of vertices ("x y [z [m]]") or of nested parenthesized lists
const parseList = (text: string): NestedCoordinates[] | null => {
    const parts = splitTopLevel(text);
    if (!parts) return null;

    const items: NestedCoordinates[] = [];
    for (const rawPart of parts) {
        const part = rawPart.trim();
        if (part.startsWith("(")) {
            if (!part.endsWith(")")) return null;
            const child = parseList(part.slice(1, -1));
            if (!child) return null;
            items.push(child);
        } else {
            const vertex = part.split(/\s+/).map((value) => (value === "" ? NaN : Number(value)));
            if (vertex.length < 2 || vertex.some((value) => !Number.isFinite(value))) return null;
            items.push(vertex);
        }
    }
    return items;
};

// Nesting level above the vertices (0 for a vertex), or -1 when the nesting is not uniform
const getDepth = (coordinates: NestedCoordinates): number => {
    if (typeof coordinates[0] === "number") return 0;
    const depths = (coordinates as NestedCoordinates[]).map(getDepth);
    return depths.length > 0 && depths.every((depth) => depth === depths[0] && depth >= 0) ? depths[0] + 1 : -1;
};

// Number of dimensions of each vertex
const getDimensions = (coordinates: NestedCoordinates): number[] =>
    typeof coordinates[0] === "number" ? [coordinates.length] : (coordinates as NestedCoordinates[]).flatMap(getDimensions);

/**
 * Converts a WKT / EWKT geometry into GeoJSON-like coordinates, keeping the rings and parts structure
 * as well as every dimension of the vertices (Z and M), whether a "Z" / "ZM" token is present or not.
 * Returns null when the geometry cannot be parsed. An EMPTY geometry has no coordinates.
 */
export const parseWKTGeometry = (wkt: unknown): ParsedWKTGeometry | null => {
    if (typeof wkt !== "string") return null;

    const match = WKT_REGEXP.exec(wkt);
    if (!match) return null;

    const type = WKT_GEOMETRY_TYPES[match[1].toUpperCase()];
    const body = match[2];
    if (body.toUpperCase() === "EMPTY") return { type, coordinates: [] };

    const list = parseList(body.slice(1, -1));
    if (!list) return null;
    const depth = getDepth(list);

    // Every vertex must have the same number of dimensions
    const dimensions = getDimensions(list);
    if (dimensions.some((dimension) => dimension !== dimensions[0])) return null;

    switch (type) {
        case "Point":
            return depth === 1 && list.length === 1 ? { type, coordinates: list[0] as number[] } : null;
        case "LineString":
            return depth === 1 ? { type, coordinates: list as number[][] } : null;
        case "MultiPoint":
            // Both "MULTIPOINT(1 2, 3 4)" and "MULTIPOINT((1 2), (3 4))" are send by espaceco
            if (depth === 1) return { type, coordinates: list as number[][] };
            if (depth === 2 && (list as number[][][]).every((point) => point.length === 1)) {
                return { type, coordinates: (list as number[][][]).map((point) => point[0]) };
            }
            return null;
        case "Polygon":
        case "MultiLineString":
            return depth === 2 ? { type, coordinates: list as number[][][] } : null;
        case "MultiPolygon":
            return depth === 3 ? { type, coordinates: list as number[][][][] } : null;
        default:
            return null;
    }
};
