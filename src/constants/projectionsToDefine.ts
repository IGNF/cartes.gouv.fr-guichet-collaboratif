import proj4 from "proj4";
import { register } from "ol/proj/proj4";

interface ProjectionDefinition {
    code: string;
    definition: string;
    /** Left as is when proj4 already defines the code */
    keepExisting?: boolean;
}

const PROJECTION_DEFINITIONS: ProjectionDefinition[] = [
    // Lambert projections
    {
        code: "EPSG:2154",
        definition: "+proj=lcc +lat_1=49 +lat_2=44 +lat_0=46.5 +lon_0=3 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs",
        keepExisting: true,
    },
    {
        code: "IGNF:LAMB93",
        definition: "+proj=lcc +lat_1=49 +lat_2=44 +lat_0=46.5 +lon_0=3 +x_0=700000 +y_0=6600000 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs",
        keepExisting: true,
    },
    /*Ajout de quelques projections supplementaires par rapport à celles incluses dans GpPlugin */
    // Mayotte : RGM04 / UTM zone 38S
    { code: "EPSG:4471", definition: "+proj=utm +zone=38 +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs" },
    // Reunion : RGR92 / UTM zone 40S
    { code: "EPSG:2975", definition: "+proj=utm +zone=40 +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs" },
    // Guadeloupe, Martinique ... : RGAF09 / UTM zone 20N
    { code: "EPSG:5490", definition: "+proj=utm +zone=20 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs" },
    // Guyane : RGFG95 / UTM zone 22N
    { code: "EPSG:2972", definition: "+proj=utm +zone=22 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs" },
    // St-Pierre-et-Miquelon : RGSPM06 / UTM zone 21N
    { code: "EPSG:4467", definition: "+proj=utm +zone=21 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs" },
    // st barth
    { code: "EPSG:4559", definition: "+proj=utm +zone=20 +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs" },
    // 7079: RGTAAF07 / UTM zone 42S (Iles Kerguelen)
    { code: "EPSG:7079", definition: "+proj=utm +zone=42 +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs" },
    // 7076: RGTAAF07 / UTM zone 39S (Ile Crozet)
    { code: "EPSG:7076", definition: "+proj=utm +zone=39 +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs" },
    // 7074: RGTAAF07 / UTM zone 37S (Ile Europa)
    { code: "EPSG:7074", definition: "+proj=utm +zone=37 +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs" },
    // 7080: RGTAAF07 / UTM zone 43S (Iles St-Paul et Amsterdam)
    { code: "EPSG:7080", definition: "+proj=utm +zone=43 +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs" },
    // 8455: RGTAAF07 / UTM zone 53S (Terre Adélie et Ile des Pétrels)
    { code: "EPSG:8455", definition: "+proj=utm +zone=53 +south +ellps=GRS80 +towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs" },
];

/** Codes registered by addProjectionsToProj4 */
export const DEFINED_PROJECTION_CODES = PROJECTION_DEFINITIONS.map(({ code }) => code);

/** True when both codes are defined here with the same definition (EPSG:2154 / IGNF:LAMB93) */
export const haveSameDefinition = (a: string, b: string): boolean => {
    const definitionA = PROJECTION_DEFINITIONS.find(({ code }) => code === a)?.definition;
    return definitionA !== undefined && definitionA === PROJECTION_DEFINITIONS.find(({ code }) => code === b)?.definition;
};

function addProjectionsToProj4() {
    PROJECTION_DEFINITIONS.forEach(({ code, definition, keepExisting }) => {
        if (!keepExisting || !proj4.defs(code)) proj4.defs(code, definition);
    });
    register(proj4);
}

export default addProjectionsToProj4;
