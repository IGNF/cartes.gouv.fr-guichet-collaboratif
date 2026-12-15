import { useEffect, useMemo } from "react";
import { Feature } from "ol";
import VectorLayer from "ol/layer/Vector";
import VectorSource from "ol/source/Vector";
import { StyleLike } from "ol/style/Style";

import { useMapStore } from "@/store";

const HIGHLIGHT_OVERLAY_Z_INDEX = 1000;

// Canvas overlay: the WebGL layers cannot be restyled per feature
export default function useHighlightOverlay(style: StyleLike, enabled: boolean, zIndex = HIGHLIGHT_OVERLAY_Z_INDEX) {
    const map = useMapStore((state) => state.map);

    const source = useMemo(() => new VectorSource<Feature>({ wrapX: false }), []);
    const layer = useMemo(() => new VectorLayer({ source, zIndex, updateWhileAnimating: true, updateWhileInteracting: true }), [source, zIndex]);

    useEffect(() => {
        if (!map || !enabled) return;

        layer.setMap(map);

        return () => {
            layer.setMap(null);
            source.clear(true);
        };
    }, [map, enabled, layer, source]);

    useEffect(() => layer.setStyle(style), [layer, style]);

    return source;
}
