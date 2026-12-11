import { useCallback, useEffect, useMemo, useRef } from "react";
import { useCommunityStore } from "@/store/useCommunityStore";
import VectorSource, { VectorSourceEvent } from "ol/source/Vector";
import WebGLVectorLayer from "ol/layer/WebGLVector";
import { Collection, Feature } from "ol";
import { Geometry } from "ol/geom";
import GeoJSON from "ol/format/GeoJSON";
import { ArrayGeoJSONProps, CommunityGeoservice, GeoJSONProps, StatusMessage } from "@/constants/communities/types";
import { CancelledError, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useContributionStore, useMapStore } from "@/store";
import { declareComponentKeys, useTranslation } from "@/i18n";

import { transformExtent } from "ol/proj";
import { containsExtent, createEmpty, Extent, extend, getDifference, getHeight, getIntersection, getWidth } from "ol/extent";
import { arrayToGeoJSON, getGeoJSONProps } from "@/constants/communities/utils";
import { getDirectionStyles, getWebGLStyle, resolveLabelTemplate } from "@/constants/styles";
import {
    COORD_EPSILON,
    FEATURE_TYPE_SELECTED_PROPERTY,
    LAYER_FEATURE_TYPE,
    SOURCE_PENDING_SWAP_PROPERTY,
    TILE_MAX_FEATURES,
    WFS_LOAD_BUFFER_RATIO,
    WFS_MAX_LOAD_EXTENTS,
    DEFAULT_ALERT_TIMEOUT,
} from "@/constants";
import { LABEL_DEFAULT_COLOR, WHITE_COLOR } from "@/constants/colors";
import { getSourceRevision } from "@/constants/utils";
import { ContributionType } from "@/constants/contributions/types";
import { getFeatureBackendId } from "@/constants/contributions/utils";
import VectorLayer from "ol/layer/Vector";
import { Fill, Stroke, Style } from "ol/style";
import Text from "ol/style/Text";
import { LayerGroupSource } from "@/classes/LayerGroupSource";
import { ObjectEvent } from "ol/Object";
import { EventsKey } from "ol/events";
import { unByKey } from "ol/Observable";
import { getAxiosApi } from "@/api";

type WFSData = GeoJSONProps | ArrayGeoJSONProps[];

interface ExtentLoad {
    extent: Extent;
    revision: number;
    queryKey: string[] | null;
    cancelled: boolean;
}

interface SourceLoadState {
    // avoid multiple simultaneous loads of the same extent and multiple errors
    loads: Set<ExtentLoad>;
    buffer: { revision: number; pages: WFSData[] } | null;
    lastErrorAlert: number;
    loaded: { revision: number; extents: Extent[] };
}

const sourceLoadStates = new WeakMap<VectorSource, SourceLoadState>();

const getSourceLoadState = (source: VectorSource): SourceLoadState => {
    let state = sourceLoadStates.get(source);
    if (!state) {
        state = { loads: new Set(), buffer: null, lastErrorAlert: 0, loaded: { revision: 0, extents: [] } };
        sourceLoadStates.set(source, state);
    }
    return state;
};

const shouldAlertLoadError = (state: SourceLoadState) => {
    const now = Date.now();
    if (now - state.lastErrorAlert < DEFAULT_ALERT_TIMEOUT) return false;
    state.lastErrorAlert = now;
    return true;
};

// Extent grown by a margin, so small pan does not need refresh
const getMarginExtent = (extent: Extent): Extent => {
    const marginX = WFS_LOAD_BUFFER_RATIO * getWidth(extent);
    const marginY = WFS_LOAD_BUFFER_RATIO * getHeight(extent);
    return [extent[0] - marginX, extent[1] - marginY, extent[2] + marginX, extent[3] + marginY];
};

const getViewExtent = (): Extent | null => {
    const map = useMapStore.getState().map;
    const size = map?.getSize();
    return map && size ? map.getView().calculateExtent(size) : null;
};

// Sharing an edge is not enough: the extents requested around an already loaded one touch it
const overlaps = (extent1: Extent, extent2: Extent) => {
    const intersection = getIntersection(extent1, extent2);
    return getWidth(intersection) > COORD_EPSILON && getHeight(intersection) > COORD_EPSILON;
};

// A load is still needed while it overlaps the view with its margin
const isExtentInView = (extent: Extent) => {
    const viewExtent = getViewExtent();
    return !viewExtent || overlaps(extent, getMarginExtent(viewExtent));
};

// Parts of the extent that none of the already requested extents covers. Slivers are dropped: after a pan back and forth,
// the edges of the view and of a requested extent only differ by a rounding error, not worth a request
const subtractExtents = (extent: Extent, covered: Extent[]) =>
    covered
        .reduce<Extent[]>((pieces, coveredExtent) => pieces.flatMap((piece) => getDifference(piece, coveredExtent)), [extent])
        .filter((piece) => getWidth(piece) > COORD_EPSILON && getHeight(piece) > COORD_EPSILON);

// The strategy must not mutate anything: OpenLayers calls it on every render
const getExtentsToLoad = (source: VectorSource, extent: Extent): Extent[] => {
    const { loaded } = getSourceLoadState(source);
    const covered = loaded.revision === getSourceRevision(source) ? loaded.extents : [];
    if (!subtractExtents(extent, covered).length) return [];

    const pieces = subtractExtents(getMarginExtent(extent), covered);
    if (pieces.length <= WFS_MAX_LOAD_EXTENTS) return pieces;
    return [pieces.reduce(extend, createEmpty())];
};

// Both go together, otherwise an extent given back would be considered loaded by the strategy
const recordLoadedExtent = (state: SourceLoadState, revision: number, extent: Extent) => {
    if (state.loaded.revision !== revision) state.loaded = { revision, extents: [] };
    state.loaded.extents = state.loaded.extents.filter((loadedExtent) => !containsExtent(extent, loadedExtent));
    state.loaded.extents.push(extent);
};

const releaseExtent = (source: VectorSource, state: SourceLoadState, revision: number, extent: Extent) => {
    source.removeLoadedExtent(extent);
    if (state.loaded.revision === revision) state.loaded.extents = state.loaded.extents.filter((loadedExtent) => loadedExtent !== extent);
};

const isLoadCancelled = (error: unknown) => error instanceof CancelledError || axios.isCancel(error);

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

    async function wfsLoader(extent: Extent, wfsSource: VectorSource) {
        const loadState = getSourceLoadState(wfsSource);
        const revision = getSourceRevision(wfsSource);
        // One entry per requested extent
        const load: ExtentLoad = { extent, revision, queryKey: null, cancelled: false };
        const pendingPages: WFSData[] = [];
        loadState.loads.add(load);
        recordLoadedExtent(loadState, revision, extent);

        try {
            for (let page = 0; ; page++) {
                if (revision !== getSourceRevision(wfsSource)) return;
                // Not requested at all if the view has left the extent (delegate to ol)
                if (load.cancelled || !isExtentInView(extent)) {
                    releaseExtent(wfsSource, loadState, revision, extent);
                    return;
                }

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
                load.queryKey = queryKey;
                let data: WFSData;
                try {
                    data = await queryClient.query({
                        queryKey,
                        queryFn: async ({ signal }) => {
                            const api = await getAxiosApi();
                            const { data } = await api.get(url, { signal });
                            return data;
                        },
                        retry: (failureCount, error) => failureCount < 1 && !isLoadCancelled(error),
                        staleTime: Infinity,
                        gcTime: 0,
                    });
                } finally {
                    load.queryKey = null;
                }

                if (revision !== getSourceRevision(wfsSource)) return;

                const hasNextPage = (Array.isArray(data) ? data.length : data.features.length) === TILE_MAX_FEATURES;

                if (wfsSource.get(SOURCE_PENDING_SWAP_PROPERTY) === true) {
                    pendingPages.push(data);
                } else {
                    addFeaturesToSource(wfsSource, data);
                }
                if (!hasNextPage) break;
            }

            if (pendingPages.length) {
                if (loadState.buffer?.revision !== revision) loadState.buffer = { revision, pages: [] };
                loadState.buffer.pages.push(...pendingPages);
            }
        } catch (error) {
            // Whatever the cause, the extent has not been (fully) loaded (delegate to ol)
            releaseExtent(wfsSource, loadState, revision, extent);
            if (load.cancelled || isLoadCancelled(error)) return;
            if (!shouldAlertLoadError(loadState)) return;
            addAlertMessage(StatusMessage.error, t("loading_layer_error", { layerTitle: geoservice.title }));
        } finally {
            loadState.loads.delete(load);
            if (revision === getSourceRevision(wfsSource) && wfsSource.get(SOURCE_PENDING_SWAP_PROPERTY) === true) {
                const isReloadInFlight = [...loadState.loads].some((l) => l.revision === revision);
                if (!isReloadInFlight) {
                    const pages = loadState.buffer?.revision === revision ? loadState.buffer.pages : [];
                    loadState.buffer = null;
                    swapSourceFeatures(wfsSource);
                    pages.forEach((pageData) => addFeaturesToSource(wfsSource, pageData));
                }
            }
        }
    }

    const wfsSource = useMemo(() => {
        const source = new VectorSource<Feature<Geometry>>({
            format: new GeoJSON(),
            loader: (extent) => {
                void wfsLoader(extent as Extent, source);
            },
            strategy: (extent): Extent[] => getExtentsToLoad(source, extent as Extent),
        });

        return source;
    }, [addAlertMessage, addFeaturesToSource, geoProjCode, geoservice, mapProjCode, queryClient, t, urlsFilters]);

    // Stop the requests of the extents the view has left, and every request of a source that is discarded
    useEffect(() => {
        const cancelLoads = (onlyOutOfView: boolean) => {
            const viewExtent = onlyOutOfView ? getViewExtent() : null;
            const neededExtent = viewExtent && getMarginExtent(viewExtent);
            getSourceLoadState(wfsSource).loads.forEach((load) => {
                if (neededExtent && overlaps(load.extent, neededExtent)) return;
                load.cancelled = true;
                if (load.queryKey) void queryClient.cancelQueries({ queryKey: load.queryKey, exact: true });
            });
        };
        const onMoveEnd = () => cancelLoads(true);

        map?.on("moveend", onMoveEnd);
        return () => {
            map?.un("moveend", onMoveEnd);
            cancelLoads(false);
        };
    }, [map, wfsSource, queryClient]);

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
        const labelMinZoom = typeLabelStyle?.labelMinZoom;
        wfsLayerLabels.setMinZoom(typeof labelMinZoom === "number" && Number.isFinite(labelMinZoom) ? labelMinZoom : -Infinity);

        const fontSize = typeLabelStyle?.fontSize && Number.isFinite(typeLabelStyle.fontSize) && typeLabelStyle.fontSize > 0 ? typeLabelStyle.fontSize : 12;
        const labelFont = `${typeLabelStyle?.fontWeight || "normal"} ${fontSize}px ${typeLabelStyle?.fontFamily || "sans-serif"}`;
        const labelFill = new Fill({ color: typeLabelStyle?.fontColor || LABEL_DEFAULT_COLOR });
        const labelStroke = new Stroke({ color: WHITE_COLOR, width: 2 });

        wfsLayer.setStyle(getWebGLStyle(geoservice, featureTypeSelectedStyle));
        wfsLayerLabels.setStyle((ft, resolution) => {
            if (ft.get(FEATURE_TYPE_SELECTED_PROPERTY)) return;

            const styles: Style[] = [];
            if (typeLabelStyle?.label) {
                const text = resolveLabelTemplate(typeLabelStyle.label, (field) => ft.get(field));
                if (text) {
                    styles.push(
                        new Style({
                            text: new Text({
                                text: text,
                                font: labelFont,
                                offsetX: typeLabelStyle?.labelXOffset,
                                offsetY: typeLabelStyle?.labelYOffset,
                                overflow: true,
                                fill: labelFill,
                                stroke: labelStroke,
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
