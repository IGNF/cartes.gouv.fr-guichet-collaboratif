import { useEffect } from "react";
import { Feature, MapBrowserEvent } from "ol";
import Layer from "ol/layer/Layer";
import { Pixel } from "ol/pixel";

import { getNearestFeatureAtPixel } from "@/constants/navigation/hitDetection";
import { linkedObjectHoverStyle } from "@/constants/styles";
import useShowMapLayer from "@/hooks/navigation/layers/useShowMapLayer";
import { isEditableTarget } from "@/hooks/useKeyEvent";
import useHighlightOverlay from "@/hooks/working-layer/useHighlightOverlay";
import useLinkedTargetLayer, { getLinkedObjectId } from "@/hooks/working-layer/useLinkedTargetLayer";
import { useMapStore } from "@/store";

// Above the selected linked objects overlay (1000)
const HOVER_OVERLAY_Z_INDEX = 1001;

export default function LinkedObjectPickInteraction() {
    const map = useMapStore((state) => state.map);
    const linkedObjectPick = useMapStore((state) => state.linkedObjectPick);
    const setLinkedObjectPick = useMapStore((state) => state.setLinkedObjectPick);
    const { mapLayer: targetMapLayer, source: targetSource } = useLinkedTargetLayer(linkedObjectPick?.targetTable.id);
    const { showLayer, refreshLayerSwitcherState } = useShowMapLayer();

    const isPicking = !!linkedObjectPick && !!targetSource;
    const hoverSource = useHighlightOverlay(linkedObjectHoverStyle, isPicking, HOVER_OVERLAY_Z_INDEX);

    useEffect(() => {
        if (!linkedObjectPick || !targetMapLayer) return;
        showLayer(targetMapLayer.source);
        refreshLayerSwitcherState();
    }, [linkedObjectPick, targetMapLayer, showLayer, refreshLayerSwitcherState]);

    useEffect(() => {
        if (!map || !linkedObjectPick || !targetSource) return;

        const { targetTable, onPick } = linkedObjectPick;
        const layerFilter = (layer: Layer) => layer.getSource() === targetSource;
        const targetElement = map.getTargetElement();
        const viewport = map.getViewport();

        let hoveredFeature: Feature | undefined;
        let frame = 0;
        let pendingPixel: Pixel | null = null;

        const setHoveredFeature = (feature?: Feature) => {
            if (feature === hoveredFeature) return;
            hoveredFeature = feature;
            hoverSource.clear(true);
            if (feature) hoverSource.addFeature(new Feature(feature.getGeometry()));
            if (targetElement) targetElement.style.cursor = feature ? "pointer" : "";
        };

        // Hit detection is costly on large layers: at most once per frame
        const onPointerMove = (evt: MapBrowserEvent) => {
            if (evt.dragging) return;
            pendingPixel = evt.pixel;
            if (frame) return;
            frame = requestAnimationFrame(() => {
                frame = 0;
                if (pendingPixel) setHoveredFeature(getNearestFeatureAtPixel(map, pendingPixel, layerFilter)?.feature);
            });
        };

        const onSingleClick = (evt: MapBrowserEvent) => {
            const feature = getNearestFeatureAtPixel(map, evt.pixel, layerFilter)?.feature;
            const id = feature && getLinkedObjectId(feature, targetTable);
            if (id) onPick(id);
        };

        const onPointerLeave = () => {
            pendingPixel = null;
            setHoveredFeature(undefined);
        };

        // Capture phase: Escape must only end the pick mode, not also close the form; Delete must not delete the edited object (map key handlers)
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Delete" && !isEditableTarget(e.target)) e.stopPropagation();
            if (e.key !== "Escape") return;
            e.stopPropagation();
            setLinkedObjectPick(null);
        };

        map.on("pointermove", onPointerMove);
        map.on("singleclick", onSingleClick);
        viewport?.addEventListener("mouseleave", onPointerLeave);
        document.addEventListener("keydown", onKeyDown, true);

        return () => {
            map.un("pointermove", onPointerMove);
            map.un("singleclick", onSingleClick);
            viewport?.removeEventListener("mouseleave", onPointerLeave);
            document.removeEventListener("keydown", onKeyDown, true);
            cancelAnimationFrame(frame);
            setHoveredFeature(undefined);
        };
    }, [map, linkedObjectPick, targetSource, hoverSource, setLinkedObjectPick]);

    return null;
}
