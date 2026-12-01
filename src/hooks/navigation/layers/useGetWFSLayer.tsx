import { useCallback, useEffect, useMemo, useRef } from "react";
import { useCommunityStore } from "@/store/useCommunityStore";
import VectorSource, { VectorSourceEvent } from "ol/source/Vector";
import WebGLVectorLayer from "ol/layer/WebGLVector";
import { Collection, Feature } from "ol";
import { Geometry } from "ol/geom";
import GeoJSON from "ol/format/GeoJSON";
import { bbox as bboxStrategy } from "ol/loadingstrategy";
import { ArrayGeoJSONProps, CommunityGeoservice, GeoJSONProps, StatusMessage } from "@/constants/communities/types";
import { useQueryClient } from "@tanstack/react-query";
import { useContributionStore, useMapStore } from "@/store";
import { declareComponentKeys, useTranslation } from "@/i18n";

import { transformExtent } from "ol/proj";
import { Extent } from "ol/extent";
import { arrayToGeoJSON, getGeoJSONProps } from "@/constants/communities/utils";
import { getDirectionStyles, getWebGLStyle } from "@/constants/styles";
import { FEATURE_TYPE_SELECTED_PROPERTY, LAYER_FEATURE_TYPE, SOURCE_PENDING_SWAP_PROPERTY, TILE_MAX_FEATURES } from "@/constants";
import { getSourceRevision } from "@/constants/utils";
import { ContributionType } from "@/constants/contributions/types";
import { getFeatureBackendId } from "@/constants/contributions/utils";
import VectorLayer from "ol/layer/Vector";
import { Stroke, Style } from "ol/style";
import Text from "ol/style/Text";
import { LayerGroupSource } from "@/classes/LayerGroupSource";
import { ObjectEvent } from "ol/Object";
import { EventsKey } from "ol/events";
import { unByKey } from "ol/Observable";
import { getAxiosApi } from "@/api";

type WFSData = GeoJSONProps | ArrayGeoJSONProps[];

function useGetWFSLayer(geoservice: CommunityGeoservice) {
    const { addAlertMessage } = useCommunityStore();
    const { map, featureTypeSelectedStyle, setFeatureTypeSelectedStyle } = useMapStore();

    const queryClient = useQueryClient();

    const { t } = useTranslation({ useGetWFSLayer });

    const mapProjCode = useMemo(() => map?.getView()?.getProjection().getCode() ?? "EPSG:3857", [map]);
    const geoProjCode = useMemo(() => geoservice.columns?.find((c) => c.name === geoservice.geometryName)?.crs ?? "EPSG:3857", [geoservice]);
    const filterDetruit = useMemo(() => (geoservice.columns?.find((c) => c.name === "detruit") ? '"detruit":false' : ""), [geoservice]);
    const filterFictif = useMemo(() => (geoservice.columns?.find((c) => c.name === "fictif") ? '"fictif":false' : ""), [geoservice]);

    const urlsFilters = useMemo(() => {
        const filters = [filterDetruit, filterFictif].filter((f) => !!f);

        if (filters.length) {
            return `&filter={${filters.join(",")}}`;
        }
        return "";
    }, [filterDetruit, filterFictif]);

    const selectedStyle = featureTypeSelectedStyle.find((style) => style.layer === geoservice.layer);

    const addFeaturesToSource = useCallback(
        (wfsSource: VectorSource, data: GeoJSONProps | ArrayGeoJSONProps[]) => {
            let newData;
            if (Array.isArray(data)) {
                newData = arrayToGeoJSON(data, geoservice);
            } else {
                newData = getGeoJSONProps(data, geoservice);
            }

            const features = new GeoJSON().readFeatures(newData, {
                dataProjection: geoProjCode,
                featureProjection: mapProjCode,
            });

            // The server still holds the features deleted locally until the contributions are saved: do not bring them back
            const deletedIds = new Set<unknown>(
                useContributionStore
                    .getState()
                    .contributions.filter((contr) => contr.type === ContributionType.DELETE && contr.layer === geoservice.layer)
                    .map((contr) => getFeatureBackendId(contr.feature))
                    .filter((id) => id !== undefined && id !== null)
            );

            wfsSource.addFeatures(deletedIds.size ? features.filter((feature) => !deletedIds.has(getFeatureBackendId(feature))) : features);
        },
        [geoProjCode, mapProjCode, geoservice]
    );
    /**
     * After a transaction the source is reloaded without being cleared first (see reloadSourceKeepingFeatures), so that the
     * layer does not flash: the features on screen are replaced, in one go, by the first complete response of the reload.
     */
    const swapSourceFeatures = useCallback((wfsSource: VectorSource) => {
        const { selectedObjects, setSelectedObjects } = useContributionStore.getState();
        const hasSelectedFeature = selectedObjects.some((feat) => wfsSource.hasFeature(feat));

        wfsSource.unset(SOURCE_PENDING_SWAP_PROPERTY, true);
        wfsSource.clear(true);

        // A feature selected while the reload was in flight has just been replaced
        if (hasSelectedFeature) {
            setSelectedObjects([]);
            useMapStore.getState().setClickedMapFeature(null);
        }
    }, []);

    async function wfsLoader(
        extent: Extent,
        wfsSource: VectorSource,
        page: number = 0,
        revision: number = getSourceRevision(wfsSource),
        pendingPages: WFSData[] = []
    ) {
        try {
            const transformedExtent = transformExtent(extent, mapProjCode, geoProjCode);
            const isWFS2 = geoservice.version && String(geoservice.version).startsWith("2");
            const isWFS1 = geoservice.version && String(geoservice.version).startsWith("1.0");
            const url =
                `${geoservice.url}${geoservice.url.includes("?") ? "" : "?"}SERVICE=WFS` +
                (geoservice.version ? `&VERSION=${geoservice.version || "1.1.0"}` : "") +
                `&REQUEST=GetFeature` +
                (isWFS2 ? `&TYPENAMES=${geoservice.layer}` : `&typename=${geoservice.layer}`) +
                `&outputFormat=${"application/json"}` +
                `&SRSNAME=${geoProjCode}` +
                (isWFS2
                    ? `&COUNT=${TILE_MAX_FEATURES}&STARTINDEX=${page * TILE_MAX_FEATURES}`
                    : `&maxFeatures=${TILE_MAX_FEATURES}${isWFS1 ? "" : `&offset=${page * TILE_MAX_FEATURES}`}`) +
                urlsFilters +
                `&bbox=${transformedExtent.join(",")},${geoProjCode}`;

            // The revision keeps a load started after a refresh from joining a request that is still in flight from before it
            const queryKey = [
                `GET_WFS_GET_FEATURES_${geoservice.url}_${geoservice.version}_${geoservice.layer}_${transformedExtent.join(",")}_${page}_${revision}`,
            ];
            const data: WFSData = await queryClient.query({
                queryKey,
                queryFn: async () => {
                    const api = await getAxiosApi();
                    const { data } = await api.get(url);
                    return data;
                },
                retry: 1,
                staleTime: Infinity,
                gcTime: 0,
            });

            // The source was reloaded while this request was in flight: its response may predate the reload, drop it
            if (revision !== getSourceRevision(wfsSource)) return;

            const hasNextPage = (Array.isArray(data) ? data.length : data.features.length) === TILE_MAX_FEATURES;
            const isSwapPending = wfsSource.get(SOURCE_PENDING_SWAP_PROPERTY) === true;

            // Wait for every page before swapping, otherwise the layer would only show the first one for a while
            pendingPages.push(data);
            if (!(isSwapPending && hasNextPage)) {
                if (isSwapPending) swapSourceFeatures(wfsSource);
                pendingPages.forEach((pageData) => addFeaturesToSource(wfsSource, pageData));
                pendingPages = [];
            }

            if (hasNextPage) await wfsLoader(extent, wfsSource, page + 1, revision, pendingPages);
        } catch {
            addAlertMessage(StatusMessage.error, t("loading_layer_error", { layerTitle: geoservice.title }), 3000);
            // The reload failed: the features still on screen are outdated (stale fingerprint), do not keep them
            if (revision === getSourceRevision(wfsSource) && wfsSource.get(SOURCE_PENDING_SWAP_PROPERTY) === true) {
                swapSourceFeatures(wfsSource);
            }
        }
    }

    const wfsSource = useMemo(() => {
        const source = new VectorSource<Feature<Geometry>>({
            format: new GeoJSON(),
            loader: (extent) => {
                void wfsLoader(extent as Extent, source, 0);
            },
            strategy: bboxStrategy,
        });

        return source;
    }, [addAlertMessage, addFeaturesToSource, geoProjCode, geoservice, mapProjCode, queryClient, t, urlsFilters]);

    const wfsSourceLabels = useMemo(() => new VectorSource<Feature<Geometry>>(), []);

    const wfsLayer = useMemo(() => {
        return new WebGLVectorLayer<VectorSource<Feature<Geometry>>>({
            source: wfsSource,
            style: getWebGLStyle(geoservice),
            properties: {
                name: geoservice.layer,
                title: geoservice.title,
                description: geoservice.description,
            },
            disableHitDetection: false,
        });
    }, [wfsSource, geoservice]);

    const wfsLayerLabels = useMemo(() => {
        const wfsLayerLabels = new VectorLayer<VectorSource<Feature<Geometry>>>({
            source: wfsSourceLabels,
            properties: {
                title: `${geoservice.title} labels`,
                description: geoservice.description,
            },
        });

        return wfsLayerLabels;
    }, [geoservice, wfsSourceLabels]);

    const layerGroup = useMemo(() => {
        return new LayerGroupSource({
            layers: [wfsLayer, wfsLayerLabels],
            properties: { title: geoservice.title, type: LAYER_FEATURE_TYPE, description: geoservice.description ?? "", source: wfsLayer.getSource() },
        });
    }, [wfsLayer, wfsLayerLabels, geoservice]);

    const changeFeatureProperty = useCallback((e: ObjectEvent, original: Feature, clone: Feature) => {
        const value = original.get(e.key);
        if (value) {
            clone.set(e.key, value);
        } else {
            clone.unset(e.key);
        }
    }, []);

    // Label clone of each feature of the source, with the listeners keeping both in sync
    const labelClonesRef = useRef(new Map<Feature, { clone: Feature; listeners: EventsKey[] }>());

    const addFeaturesToLabels = useCallback(
        (e: VectorSourceEvent) => {
            const feature = e.feature;
            if (!feature) return;
            const fCloned = feature.clone();
            const listeners = [
                feature.on("propertychange", (e) => changeFeatureProperty(e, feature, fCloned)),
                fCloned.on("propertychange", (e) => changeFeatureProperty(e, fCloned, feature)),
            ];
            labelClonesRef.current.set(feature, { clone: fCloned, listeners });
            wfsSourceLabels.addFeature(fCloned);
        },
        [wfsSourceLabels, changeFeatureProperty]
    );

    // A feature removed from the source (deleted, cancelled contribution...) must not leave its label / direction arrows on the map
    const removeFeatureFromLabels = useCallback(
        (e: VectorSourceEvent) => {
            const labelClone = e.feature && labelClonesRef.current.get(e.feature);
            if (!e.feature || !labelClone) return;
            unByKey(labelClone.listeners);
            labelClonesRef.current.delete(e.feature);
            if (wfsSourceLabels.hasFeature(labelClone.clone)) wfsSourceLabels.removeFeature(labelClone.clone);
        },
        [wfsSourceLabels]
    );

    // The source is cleared when its features are swapped (after a transaction): drop the label clones, they are re-created
    const onSourceClear = useCallback(() => {
        labelClonesRef.current.forEach(({ listeners }) => unByKey(listeners));
        labelClonesRef.current.clear();
        wfsSourceLabels.clear();
    }, [wfsSourceLabels]);

    useEffect(() => {
        wfsSource.on("addfeature", addFeaturesToLabels);
        wfsSource.on("removefeature", removeFeatureFromLabels);
        wfsSource.on("clear", onSourceClear);

        return () => {
            wfsSource.un("addfeature", addFeaturesToLabels);
            wfsSource.un("removefeature", removeFeatureFromLabels);
            wfsSource.un("clear", onSourceClear);
            onSourceClear();
        };
    }, [wfsSource, addFeaturesToLabels, removeFeatureFromLabels, onSourceClear, wfsSourceLabels]);

    useEffect(() => {
        if (!geoservice.featureType) return;
        const typeLabelStyle = selectedStyle?.selectedStyle?.types![0];
        if (typeLabelStyle?.labelMinZoom) wfsLayerLabels.setMinZoom(typeLabelStyle.labelMinZoom);

        wfsLayer.setStyle(getWebGLStyle(geoservice, featureTypeSelectedStyle));
        wfsLayerLabels.setStyle((ft, resolution) => {
            if (ft.get(FEATURE_TYPE_SELECTED_PROPERTY)) return;

            const styles: Style[] = [];
            if (typeLabelStyle?.label) {
                const text = ft.get(typeLabelStyle.label.replace(/\${|}/g, "") as string);
                if (text && text !== "null") {
                    styles.push(
                        new Style({
                            text: new Text({
                                text: text,
                                font: `${typeLabelStyle?.fontWeight} ${typeLabelStyle?.fontSize}px ${typeLabelStyle?.fontFamily}`,
                                offsetX: typeLabelStyle?.labelXOffset,
                                offsetY: typeLabelStyle?.labelYOffset,
                                stroke: new Stroke({
                                    color: "#fff",
                                    width: 2,
                                }),
                            }),
                        })
                    );
                }
            }

            if (typeLabelStyle?.directionField) {
                styles.push(...getDirectionStyles(ft, typeLabelStyle.directionField, resolution));
            }

            return styles.length > 0 ? styles : undefined;
        });

        if (typeLabelStyle?.label || typeLabelStyle?.directionField) {
            layerGroup.setLayers(new Collection([wfsLayer, wfsLayerLabels]));
        } else {
            layerGroup.setLayers(new Collection([wfsLayer]));
        }
    }, [featureTypeSelectedStyle, map, selectedStyle, selectedStyle?.selectedStyle.name, geoservice, wfsLayer, layerGroup, wfsSource, wfsLayerLabels]);

    useEffect(() => {
        layerGroup.set("title", geoservice.title);
        layerGroup.set("name", geoservice.layer);

        layerGroup.set("description", geoservice.description);
        layerGroup.setMinZoom(geoservice.minZoom);
        layerGroup.setMaxZoom(geoservice.maxZoom);
        if (map) {
            const mapView = map.getView();
            const minResolution = mapView?.getResolutionForZoom(geoservice.maxZoom);
            const maxResolution = mapView?.getResolutionForZoom(geoservice.minZoom);
            layerGroup.setMinResolution(minResolution);
            layerGroup.setMaxResolution(maxResolution);
        }
    }, [map, geoservice, layerGroup, wfsLayer, wfsLayerLabels]);

    useEffect(() => {
        if (!geoservice.featureType) return;
        const currentLayerStyle = featureTypeSelectedStyle.find((style) => style.layer === geoservice.layer);
        if (!currentLayerStyle) {
            setFeatureTypeSelectedStyle({ layer: geoservice.layer, selectedStyle: geoservice.styles![0] });
        }
        //eslint-disable-next-line react-hooks/exhaustive-deps
    }, [geoservice.layer, geoservice.featureType]);

    if (geoservice.extent) {
        const extent = geoservice.extent.split(",")?.map((extent) => parseFloat(extent));
        wfsLayer.setExtent(transformExtent(extent, "EPSG:4326", mapProjCode));
    }

    return layerGroup;
}

const { i18n } = declareComponentKeys<"loading_report_layer_error" | { K: "loading_layer_error"; P: { layerTitle: string }; R: string }>()(
    "useGetReportsLayer"
);
export type I18n = typeof i18n;

export default useGetWFSLayer;
