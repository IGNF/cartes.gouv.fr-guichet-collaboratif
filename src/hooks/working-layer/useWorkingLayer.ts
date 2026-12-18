import { useMemo } from "react";
import VectorSource from "ol/source/Vector";

import { useCommunityStore, useMapStore } from "@/store";

/** Current working layer: its community layer, geoservice, geometry column and the vector source of its map layer (null when not on the map) */
export default function useWorkingLayer() {
    const map = useMapStore((state) => state.map);
    const mapWorkingLayer = useMapStore((state) => state.mapWorkingLayer);
    const communityLayers = useCommunityStore((state) => state.communityLayers);

    const communityLayer = useMemo(() => communityLayers?.find((l) => l?.geoservice?.layer === mapWorkingLayer), [communityLayers, mapWorkingLayer]);
    const geoservice = communityLayer?.geoservice;
    const geometryColumn = useMemo(() => geoservice?.columns.find((col) => col.name === geoservice.geometryName), [geoservice]);

    // Read at each render
    const mapSource = map
        ?.getAllLayers()
        .find((l) => l.get("name") === mapWorkingLayer)
        ?.getSource();
    const source = mapSource instanceof VectorSource ? mapSource : null;

    return { communityLayer, geoservice, geometryColumn, source };
}
