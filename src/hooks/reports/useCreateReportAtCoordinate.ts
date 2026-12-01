import { useCallback, useMemo } from "react";
import { Coordinate } from "ol/coordinate";
import VectorSource from "ol/source/Vector";

import { FEATURE_TYPE_SELECTED_PROPERTY, REPORT_OBJECT_MAX_DISTANCE } from "@/constants";
import { InteractionType } from "@/constants/communities/types";
import { REPORTS_LAYER_TYPE } from "@/constants/reports/utils";
import { clearClusterStyles } from "@/constants/reports/utils/cluster";
import { createReportMainFeature, createSketchFeaturesFromObject, getDistanceToObjects, isWorkingLayerObject } from "@/constants/reports/utils/sketchObjects";
import { ensureDrawingLayer, getDrawingSketchStyles, setDrawingSketchMarkers } from "@/constants/utils";
import { useContributionStore, useMapStore, useModalStore, useReportStore } from "@/store";

/**
 * Creates a report whose main point is a given map coordinate (e.g. from the map context menu), without drawing it.
 * The selected objects of the working layer, if any, are copied into the sketch of the report (geometry and attributes).
 */
const useCreateReportAtCoordinate = () => {
    const { map, clickedControl, clickedMapFeature, setClickedControl, setClickedMapFeature, setWorkingLayerDrawerOpened } = useMapStore();
    const { selectedObjects, setSelectedObjects } = useContributionStore();
    const { drawerOpened, selectedReport, setDrawerOpened, setPendingReportPosition } = useReportStore();
    const { confirmFarReportModal } = useModalStore();

    const sketchObjects = useMemo(
        () => (selectedObjects.length > 0 ? selectedObjects : clickedMapFeature ? [clickedMapFeature] : []).filter(isWorkingLayerObject),
        [clickedMapFeature, selectedObjects]
    );

    // Check conflicting conditions for creating a report
    const canCreateReport =
        !!map &&
        !drawerOpened &&
        !selectedReport &&
        (!clickedControl ||
            clickedControl.interaction === null ||
            clickedControl.interaction === InteractionType.SELECT ||
            clickedControl.interaction === InteractionType.CREATE_REPORT);

    const createReportAt = useCallback(
        (coordinate: Coordinate) => {
            if (!map) return;
            const drawingSource = ensureDrawingLayer(map);
            if (!drawingSource) return;

            const reportClusterLayer = map
                .getAllLayers()
                .find((layer) => layer.get("type") === REPORTS_LAYER_TYPE && layer.getSource() instanceof VectorSource);
            clearClusterStyles(reportClusterLayer?.getSource() as VectorSource);

            // The main point is added first: it must stay the first point of the drawing layer
            const sketchStyles = getDrawingSketchStyles(map);
            drawingSource.addFeatures([
                createReportMainFeature(coordinate),
                ...sketchObjects.flatMap((object) => createSketchFeaturesFromObject(object, sketchStyles)),
            ]);
            setDrawingSketchMarkers(map, true);

            // Same state as once the main point has been drawn with the "create report" tool
            selectedObjects.forEach((feature) => feature.unset(FEATURE_TYPE_SELECTED_PROPERTY));
            setSelectedObjects([]);
            setWorkingLayerDrawerOpened(false);
            setClickedMapFeature(null);
            setClickedControl(null);
            setDrawerOpened(true);
        },
        [map, sketchObjects, selectedObjects, setSelectedObjects, setWorkingLayerDrawerOpened, setClickedMapFeature, setClickedControl, setDrawerOpened]
    );

    // Confirmation modal if report is too far from one of the sketch
    const requestReportAt = useCallback(
        (coordinate: Coordinate) => {
            if (!map || !canCreateReport) return;

            const distance = getDistanceToObjects(coordinate, sketchObjects, map.getView().getProjection());
            if (distance !== undefined && distance > REPORT_OBJECT_MAX_DISTANCE) {
                setPendingReportPosition({ coordinate, distance });
                confirmFarReportModal.open();
                return;
            }
            createReportAt(coordinate);
        },
        [map, canCreateReport, sketchObjects, setPendingReportPosition, confirmFarReportModal, createReportAt]
    );

    return { canCreateReport, sketchObjects, requestReportAt, createReportAt };
};

export default useCreateReportAtCoordinate;
