import { useMemo } from "react";
import { Feature } from "ol";

import { LayerGroupSource } from "@/classes/LayerGroupSource";
import { FEATURE_TYPE_DATA_PROPERTY } from "@/constants";
import { FeatureTypeColumnTargetTable } from "@/constants/communities/types";
import { useCommunityStore } from "@/store";

export const getLinkedObjectId = (feature: Feature, targetTable: FeatureTypeColumnTargetTable): string | null => {
    const id = feature.get(FEATURE_TYPE_DATA_PROPERTY)?.[targetTable.id_name] ?? feature.getId();
    return id === undefined || id === null || id === "" ? null : String(id);
};

export default function useLinkedTargetLayer(targetTableId?: number) {
    const mapLayers = useCommunityStore((state) => state.mapLayers);

    const mapLayer = useMemo(
        () => (targetTableId === undefined ? undefined : mapLayers.find((layer) => layer.source.get("table") === targetTableId)),
        [mapLayers, targetTableId]
    );

    const source = useMemo(() => (mapLayer?.source instanceof LayerGroupSource ? mapLayer.source.getSource() : null), [mapLayer]);

    return { mapLayer, source };
}
