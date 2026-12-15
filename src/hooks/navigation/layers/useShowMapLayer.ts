import { useCallback } from "react";
import BaseLayer from "ol/layer/Base";

import { useMapStore } from "@/store";

const getLayerVisibilityButton = (olLayer: BaseLayer) => {
    const gpLayerId = (olLayer as unknown as { gpLayerId?: number }).gpLayerId;
    if (gpLayerId === undefined) return null;

    const switcherControl = document.querySelector('div[id^="GPlayerSwitcher-"]');
    return switcherControl?.querySelector(`button[id^='GPvisibilityPicto_ID_${gpLayerId}-']`);
};

// Through the layer switcher, so that its checkbox stays in sync
export default function useShowMapLayer() {
    const map = useMapStore((state) => state.map);
    const mapSwitcher = useMapStore((state) => state.mapSwitcher);

    const refreshLayerSwitcherState = useCallback(() => {
        mapSwitcher?.changed();
        map?.render();
    }, [map, mapSwitcher]);

    const showLayer = useCallback((olLayer: BaseLayer) => {
        if (olLayer.getVisible()) return;

        const visibilityButton = getLayerVisibilityButton(olLayer);
        if (visibilityButton instanceof HTMLButtonElement) {
            visibilityButton.click();
        } else {
            olLayer.setVisible(true);
        }
    }, []);

    return { showLayer, refreshLayerSwitcherState };
}
