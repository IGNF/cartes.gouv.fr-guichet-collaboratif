import { Pixel } from "ol/pixel";
import { CommunityReport, GeometryFeatueParams } from "../types";
import { Feature, Map } from "ol";
import { Coordinate } from "ol/coordinate";
import VectorSource from "ol/source/Vector";
import { clusterReportCircleStyle, clusterStyle, strokeStyleCommon } from "@/constants/styles";

export const isPointGeometryAtPixel = (pointGeom: GeometryFeatueParams, pixel: Pixel, map: Map, radiusPx = 9) => {
    if (!pointGeom) return false;
    const coord = map.getCoordinateFromPixel(pixel);
    const pt = pointGeom.getCoordinates() as Coordinate;
    const res = map.getView().getResolution() || 0;
    const tol = radiusPx * res;

    const dx = coord[0] - pt[0];
    const dy = coord[1] - pt[1];
    return Math.hypot(dx, dy) <= tol;
};

type ClusterNodeGeometry = NonNullable<GeometryFeatueParams>;
type ClusterNode = { coord: Coordinate; reportData: CommunityReport | undefined };

const NODE_HIT_RADIUS = 9;
const SELECTED_NODE_HIT_RADIUS = 12;

// Nodes of a spidered cluster: the geometries of its array style which carry a report
const getClusterNodeGeometries = (feature: Feature): ClusterNodeGeometry[] => {
    const style = feature.getStyle();
    if (!Array.isArray(style)) return [];
    return style.map((s) => s.getGeometry() as GeometryFeatueParams).filter((g): g is ClusterNodeGeometry => !!g?.get?.("reportData"));
};

const setSpiderStyles = (feature: Feature, nodes: ClusterNode[], selectedReportId?: number) => {
    const center = (feature.getGeometry() as GeometryFeatueParams)?.getCoordinates() as Coordinate;
    const styles = [clusterStyle(feature)];

    nodes.forEach(({ coord, reportData }) => {
        const selected = selectedReportId !== undefined && reportData?.id === selectedReportId;
        styles.push(strokeStyleCommon(center, coord, selected));

        const circleStyle = clusterReportCircleStyle(coord, reportData?.status, selected);
        const geometry = circleStyle.getGeometry() as ClusterNodeGeometry;
        geometry.set("reportData", reportData);
        geometry.set("selected", selected);
        styles.push(circleStyle);
    });

    feature.setStyle(styles);
};

// Member of a spidered cluster whose node is at the given pixel
export const getClusterNodeAtPixel = (feature: Feature, pixel: Pixel, map: Map): Feature | undefined => {
    const node = getClusterNodeGeometries(feature).find((geometry) =>
        isPointGeometryAtPixel(geometry, pixel, map, geometry.get("selected") ? SELECTED_NODE_HIT_RADIUS : NODE_HIT_RADIUS)
    );
    if (!node) return undefined;
    const features = feature.get("features") as Feature[];
    return features?.find((f) => f.get("reportData")?.id === node.get("reportData")?.id);
};

export const setSelectedClusterNode = (feature: Feature, reportId?: number) => {
    const geometries = getClusterNodeGeometries(feature);
    if (!geometries.length) return;

    const selectedId = geometries.some((g) => g.get("reportData")?.id === reportId) ? reportId : undefined;
    const currentId: number | undefined = geometries.find((g) => g.get("selected"))?.get("reportData")?.id;
    if (selectedId === currentId) return;

    setSpiderStyles(
        feature,
        geometries.map((g) => ({ coord: g.getCoordinates() as Coordinate, reportData: g.get("reportData") })),
        selectedId
    );
};

// Keeps the highlighted node of the spidered clusters in sync with the selected report
export const syncSelectedClusterNode = (clusterSource: VectorSource, reportId?: number) => {
    clusterSource?.getFeatures()?.forEach((clusterFeature) => setSelectedClusterNode(clusterFeature, reportId));
};

export const getClickedReport = (feature: Feature, clickedPixel: Pixel, map: Map) => {
    const clickedFeature = getClusterNodeAtPixel(feature, clickedPixel, map);
    if (clickedFeature) {
        setSelectedClusterNode(feature, clickedFeature.get("reportData")?.id);
    }
    return clickedFeature;
};

export const clearClusterStyles = (clusterSource: VectorSource, feature: Feature | null = null) => {
    clusterSource?.getFeatures()?.forEach((clusterFeature) => {
        if (clusterFeature === feature) return;
        if (clusterFeature.get("features")?.length > 1) {
            clusterFeature.setStyle(clusterStyle(clusterFeature));
        }
    });
};

export const showClusterFeatures = (feature: Feature, resolution: number = 0, clusterSource: VectorSource, selectedReportId?: number) => {
    clearClusterStyles(clusterSource, feature);

    if (Array.isArray(feature.getStyle())) {
        feature.setStyle(clusterStyle(feature));
        return;
    }
    const features: Feature[] = feature.get("features");

    if (features.length === 1) return;

    const total: number = features.length;
    const center = (feature.getGeometry() as GeometryFeatueParams)?.getCoordinates() as Coordinate;
    const nodes: ClusterNode[] = [];

    const separation = Math.max(features.length + 5, 20);
    const resolutionFactor = resolution;
    const baseRadius = 30;

    for (let i = 0; i < total; i++) {
        const currentFeature = features[i];

        let radius = separation * Math.sqrt(i + 3);
        let angle = radius / (total / 2);

        if (total <= 10) {
            angle = ((2 * Math.PI) / total) * i;
            radius = baseRadius + total * 2;
        }

        const offsetX = radius * Math.cos(angle);
        const offsetY = radius * Math.sin(angle);

        const spiralCoord = [center[0] + offsetX * resolutionFactor, center[1] + offsetY * resolutionFactor];

        nodes.push({ coord: spiralCoord, reportData: currentFeature.get("reportData") });
    }

    setSpiderStyles(feature, nodes, selectedReportId);
};
