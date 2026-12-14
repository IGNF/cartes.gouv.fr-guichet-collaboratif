import { useEffect } from "react";
import { Map } from "ol";
import { CollectionEvent } from "ol/Collection";
import BaseLayer from "ol/layer/Base";

const SWITCHER_DISPLAY_PROPERTY = "display";

/*
 Keeps the map layers matching `shouldHide` out of the layer switcher, including the ones added later.
 `shouldHide` must be a stable reference (module-level function or useCallback).
 */
export default function useHideLayersFromSwitcher(map: Map | null, shouldHide: (layer: BaseLayer) => boolean) {
    useEffect(() => {
        if (!map) return;

        const hide = (layer: BaseLayer) => {
            if (shouldHide(layer)) layer.set(SWITCHER_DISPLAY_PROPERTY, false);
        };
        const onAdd = (event: CollectionEvent<BaseLayer>) => hide(event.element);

        const layers = map.getLayers();
        layers.forEach(hide);
        layers.on("add", onAdd);

        return () => {
            layers.un("add", onAdd);
        };
    }, [map, shouldHide]);
}
