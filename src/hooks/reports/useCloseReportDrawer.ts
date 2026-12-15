import { useCallback } from "react";
import VectorSource from "ol/source/Vector";

import { useCommunityStore, useMapStore, useReportStore } from "@/store";
import { REPORTS_LAYER_TYPE } from "@/constants/reports/utils";
import { getCenterReportMessage, isDrawingLayer, setDrawingSketchMarkers, showCenterReportButtons } from "@/constants/utils";
import useSketchDiscardGuard from "@/hooks/reports/useSketchDiscardGuard";

/*
 Closes the report drawer (creation, display or edition) and cleans the map of its temporary features.
 `requestCloseDrawer` asks for confirmation first when the sketch has unsaved changes.
 */
export default function useCloseReportDrawer() {
    const { selectedReport, setEditReport, setSelectedReport, setSelectedFeatures, setDrawerOpened, setTableDrawerOpened } = useReportStore();
    const { map, clickedTool, setClickedTool } = useMapStore();
    const { alertMessages, removeAlertMessage } = useCommunityStore();
    const guardSketchDiscard = useSketchDiscardGuard();

    const releaseReportTools = useCallback(() => {
        const activeToolBtn = document.querySelector(`button[id*="drawing-tool-"].drawing-tool-active`) as HTMLButtonElement | null;
        activeToolBtn?.click();
        if (clickedTool?.clicked && clickedTool.name) {
            setClickedTool({ name: clickedTool.name, clicked: false });
        }

        const isNotified = getCenterReportMessage(alertMessages);
        if (isNotified) {
            removeAlertMessage(isNotified.id);
        }
    }, [alertMessages, clickedTool, setClickedTool, removeAlertMessage]);

    const handleCloseDrawer = useCallback(() => {
        if (!selectedReport) {
            const drawingSource = map?.getAllLayers().find(isDrawingLayer)?.getSource() as VectorSource | undefined;
            if (drawingSource) {
                const newFeatures = drawingSource.getFeatures().filter((f) => f.get("new"));
                drawingSource.removeFeatures(newFeatures);
            }
        } else {
            const reportLayer = map?.getAllLayers().find((layer) => layer.get("type") === REPORTS_LAYER_TYPE);
            const reportSource = reportLayer?.getSource() as VectorSource;
            const clusterFeatures = reportSource
                ?.getFeatures()
                .map((f) => f.get("features") || f)
                .flat();
            const reportFeatures = clusterFeatures.filter((fc) => fc && !fc.get("main") && fc.get("reportData")?.id === selectedReport.id);

            reportSource?.removeFeatures(reportFeatures);
        }

        releaseReportTools();

        showCenterReportButtons(false);
        setDrawingSketchMarkers(map, false);
        setDrawerOpened(false);
        setEditReport(false);
        setTableDrawerOpened(false);
        setSelectedReport(null);
        setSelectedFeatures([]);
    }, [selectedReport, releaseReportTools, setDrawerOpened, setEditReport, setTableDrawerOpened, setSelectedReport, setSelectedFeatures, map]);

    const requestCloseDrawer = useCallback(() => guardSketchDiscard(handleCloseDrawer), [guardSketchDiscard, handleCloseDrawer]);

    return { releaseReportTools, handleCloseDrawer, requestCloseDrawer, guardSketchDiscard };
}
