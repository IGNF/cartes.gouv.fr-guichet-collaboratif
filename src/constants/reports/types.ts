import { Feature, Map } from "ol";
import { Geometry } from "ol/geom";
import { Coordinate } from "ol/coordinate";
import { Pixel } from "ol/pixel";
import VectorSource from "ol/source/Vector";

export type Severity = "success" | "info" | "warning" | "error" | "new";
export type StatusKey = "submit" | "pending0" | "pending" | "pending1" | "pending2" | "valid" | "valid0" | "reject" | "reject0" | "test";
export type SketchType = "Point" | "Ligne" | "Polygone";

export enum SketchFeatureType {
    Point = "Point",
    LineString = "Ligne",
    MultiLineString = "MultiLigne",
    Polygon = "Polygone",
    MultiPolygon = "MultiPolygone",
}

export const sketchFeatureTypeLabel: Record<string, string> = {
    Point: "Point",
    LineString: "Ligne",
    MultiLineString: "Ligne",
    Polygon: "Polygone",
    MultiPolygon: "Polygone",
};

export type ParamsReport = {
    feature: Feature;
    geomType: string;
    closeFunc: () => void;
};

export type MutationReportParams = {
    reportId: number;
    body: Reply;
};

type CommuneData = {
    name: string;
    title: string;
    type: { name: string; title: string };
    deleted?: boolean;
    extent?: number[];
};

type AuthorData = {
    id: number;
    username: string;
};

type DepartementData = {
    name: string;
    title: string;
};

export type CoordinateType = number[] | number[][] | number[][][];

export type GeometryFeatueParams =
    | (Geometry & { getCoordinates: () => Coordinate | Coordinate[] | Coordinate[][] | Coordinate[][][]; setCoordinates: (coords: CoordinateType) => void })
    | undefined;

export interface ReportAttachment {
    id: number;
    name: string;
    size: number;
    type: string;
    url: string;
}

export type PostThemeReport = { [key: string]: string };

export interface ReportTheme {
    community: number;
    theme: string;
    attributes: PostThemeReport;
}

export interface CommunityReport {
    id: number;
    geometry: string;
    comment: string;
    themes: ReportTheme[];
    status: StatusKey;
    attachments: attachmentData[];
    sketch?: SketchReport | null;
    opening_date?: string;
    updating_date?: string;
    closing_date?: string;
    commune?: CommuneData;
    departement?: DepartementData;
    author?: AuthorData;
    attributes?: ReportTheme[];
    replies?: Reply[];
}

export enum SortType {
    ASC = "ASC",
    DESC = "DESC",
}

export type Reply = {
    id?: number;
    community?: number;
    author?: AuthorData;
    title: string;
    content: string;
    status: string;
    date?: string;
};

export interface Replies {
    replies: Reply[];
}
export interface FilterState {
    status?: string;
    theme?: string;
    author?: number | null;
    departement?: string;
    commune?: string;
    opening_date?: string;
}

export interface PostReport {
    community: number;
    geometry?: string;
    comment?: string;
    attributes?: { community?: number; theme?: string; attributes?: PostThemeReport };
    sketch?: SketchReport | null;
}

export interface FileUpload {
    id: number;
    url: string;
    name: string;
    size: number;
    type: string;
}

export type attachmentData = {
    id: number;
    short_fileName: string;
    size: number;
    mime_type: string;
    uri: string;
};

export type reportData = {
    id: number;
    geometry: string;
    comment: string;
    attributes: ReportTheme[];
    status: StatusKey;
    attachments: attachmentData[];
    sketch: string | null;
    opening_date?: string;
    updating_date?: string;
    closing_date?: string;
    author?: AuthorData;
    commune?: CommuneData;
    departement?: DepartementData;
    replies?: Reply[];
};

export type ErrorFile = {
    file: File;
    message: string;
};

export interface SketchReport {
    name: string;
    desc: string;
    contexte: {
        lat: number | string;
        lon: number | string;
        zoom: number;
    };
    objects: SketchObject[];
}

export interface SketchObject {
    geometry: string;
    type: SketchFeatureType;
    style?: {
        backcolor?: string;
        diam: number;
        frontcolor: string;
    };
    attributes?: SketchObjectAttributes;
}

// "nom" (text label) and "nature" (marker name) are derived from the style of hand-drawn sketches
export type SketchObjectAttributes = {
    nom?: string | string[];
    nature?: string;
    [key: string]: string | string[] | undefined;
};

export enum toolNames {
    point = "drawing-tool-point",
    line = "drawing-tool-line",
    polygon = "drawing-tool-polygon",
    text = "drawing-tool-text",
    edit = "drawing-tool-edit",
    display = "drawing-tool-display",
    tooltip = "drawing-tool-tooltip",
    remove = "drawing-tool-remove",
    import = "drawing-tool-import",
}

export interface ReportTool {
    type: string;
    name: string;
    imgSrc: string;
    order: number;
    title: string;
    featureType?: string[];
}

export type ClickedTool = {
    name: string;
    clicked: boolean;
};

export interface ClickedMapReportProps {
    feature: Feature;
    map: Map;
    pixel: Pixel;
    clusterSource: VectorSource;
    features: { feature: Feature; zIndex: number }[];
    handleCloseDrawer: () => void;
}
