import VectorSource from "ol/source/Vector";
import { SelectEvent } from "ol/interaction/Select";
import { Collection, Feature, MapBrowserEvent } from "ol";
import VectorLayer from "ol/layer/Vector";
import WebGLVectorLayer from "ol/layer/WebGLVector";
import { ContributionType, CustomInteraction, InteractionsProps, MergeKeepIndex } from "@/constants/contributions/types";
import { ModifyEvent } from "ol/interaction/Modify";
import { DrawEvent } from "ol/interaction/Draw";
import { DragPan, Draw, Modify } from "ol/interaction";
import {
    FEATURE_TYPE_DATA_PROPERTY,
    FEATURE_TYPE_FINGERPRINT_COLUMN,
    FEATURE_TYPE_NEW_PROPERTY,
    FEATURE_TYPE_PENDING_FORM_PROPERTY,
    FEATURE_TYPE_EDITING_PROPERTY,
    FEATURE_TYPE_SELECTED_PROPERTY,
} from "@/constants";
import {
    addFeatureProperties,
    addInteractionToMap,
    getEditedFeature,
    getSingleLineCoordinates,
    isMultiPartGeometry,
    removeInteractionFromMap,
    restoreFeature,
    setFeatNewCoords,
} from "@/constants/contributions/utils";
import { mergeFeatureGeometries } from "@/constants/contributions/utils/mergeFeatures";
import { GeometryFeatueParams } from "@/constants/reports/types";
import { Coordinate } from "ol/coordinate";
import BaseEvent from "ol/events/Event";
import { useCommunityStore, useContributionStore, useMapStore, useModalStore } from "@/store";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { CommunityLayerRoleType, CustomControlItem, GeoserviceFeatureTypeProp, InteractionType, StatusMessage } from "@/constants/communities/types";
import { REPORTS_LAYER_TYPE } from "@/constants/reports/utils";
import { getClosestSegment, getClosestSourceFeature, getNearestFeatureAtPixel, getSourceFeaturesAtCoordinate } from "@/constants/navigation/hitDetection";
import { LineString, MultiLineString, SimpleGeometry } from "ol/geom";
import { FeatureTypeMode } from "@/constants/contributions/types";
import { useTranslation } from "@/i18n";
import { useFeatureFormGuard } from "@/hooks/working-layer/useFeatureFormGuard";
import useStableCallback from "@/hooks/useStableCallback";
import ShortestPathWorker from "./shortestPath/shortestPath.worker.ts?worker";
import type { ShortestPathWorkerRequest, ShortestPathWorkerResponse } from "./shortestPath/shortestPath.worker";
import { useContributionAuthorisation } from "@/hooks/working-layer/useContributionAuthorisation";
import { useRefreshAutomaticFields } from "@/hooks/working-layer/useRefreshAutomaticFields";

let initialFeat: Feature | null = null;
let lastPointedFeat: Feature | null = null;
let clipboardFeature: Feature | null = null;

// Stays registered during a link pick mode (not an OL interaction): read at click time
const isPickingLinkedObjects = () => !!useMapStore.getState().linkedObjectPick;

const useGetInteractionsFuncs = (props: InteractionsProps) => {
    const { map, mapWorkingLayer, clickedControl, clickedMapFeature, setClickedControl, setClickedMapFeature, setClickableFeatures } = useMapStore();
    const { selectedObjects, getCreateContributions, saveContribution, setIsModifying, setSelectedObjects, setFeatureTypeMode } = useContributionStore();
    const { searchModal, exportMapModal, confirmMultipleDeselectionModal, mergeFeatureAttributesModal } = useModalStore();
    const { communityLayers, addAlertMessage, removeAlertMessage } = useCommunityStore();
    const authoriseContribution = useContributionAuthorisation();
    const refreshAutomaticFields = useRefreshAutomaticFields();

    const { t } = useTranslation({ useGetInteractionsFuncs });

    const { guard: guardPendingFeatureForm } = useFeatureFormGuard();

    const currentCommunityLayer = useMemo(() => communityLayers?.find((l) => l?.geoservice?.layer === mapWorkingLayer), [communityLayers, mapWorkingLayer]);

    /*geoservice id not layer id! */
    const snaptoIds = useMemo(
        () =>
            currentCommunityLayer?.snapto
                ?.split(",")
                .map((value) => Number(value.trim()))
                .filter((value) => !Number.isNaN(value)) ?? [],
        [currentCommunityLayer?.snapto]
    );

    /* Since there is no proper shortest path params in API
    We use filter over SnapTo to keep line layers as support */
    const shortestPathNetworkLayers = useMemo(
        () => (communityLayers ?? []).filter((l) => snaptoIds.includes(l.geoservice.id) && l.geoservice.featureType === GeoserviceFeatureTypeProp.LINE),
        [communityLayers, snaptoIds]
    );

    const shortestPathNetworkLayerNames = useMemo(() => shortestPathNetworkLayers.map((l) => l.geoservice.layer), [shortestPathNetworkLayers]);

    const isShortestPathLayer = currentCommunityLayer?.geoservice.featureType === GeoserviceFeatureTypeProp.LINE;

    const lineLayerIds = useMemo(
        () => new Set((communityLayers ?? []).filter((l) => l.geoservice.featureType === GeoserviceFeatureTypeProp.LINE).map((l) => l.geoservice.id)),
        [communityLayers]
    );

    const isShortestPathReady = Boolean(isShortestPathLayer && snaptoIds.some((id) => lineLayerIds.has(id)));

    const shortestPathLayerNames = useMemo(() => shortestPathNetworkLayers.map((l) => l.geoservice.title), [shortestPathNetworkLayers]);

    const currentMapWorkingSource = useMemo(
        () =>
            map
                ?.getAllLayers()
                .find((l) => l.get("name") === mapWorkingLayer)
                ?.getSource() as VectorSource,
        [map, mapWorkingLayer]
    );

    const clickableLayer = map
        ?.getAllLayers()
        .find((layer) => layer.get("name") === mapWorkingLayer && (layer instanceof VectorLayer || layer instanceof WebGLVectorLayer));
    const clickableSource = clickableLayer?.getSource() as VectorSource;

    const {
        selectInteraction,
        dragInteraction,
        modifyInteraction,
        modifyFeatures,
        drawPointInteraction,
        drawLineInteraction,
        drawPolygonInteraction,
        translateInteraction,
        translateFeatures,
        splitInteraction,
    } = props;

    // Add ref to get the latest interactions in ol event
    const registeredPasteHandlerRef = useRef<((e: MapBrowserEvent) => void) | null>(null);
    const shortestPathStartRef = useRef<{ feature: Feature; coordinate: Coordinate } | null>(null);

    const shortestPathWorkerRef = useRef<Worker | null>(null);
    const shortestPathPendingRef = useRef<Map<number, { resolve: (path: Coordinate[] | null) => void; reject: (reason?: unknown) => void }>>(new Map());
    const shortestPathRequestIdRef = useRef(0);
    const isComputingShortestPathRef = useRef(false);
    const shortestPathInteractionFuncRef = useRef<((e: MapBrowserEvent) => void) | null>(null);
    const registeredShortestPathHandlerRef = useRef<((e: MapBrowserEvent) => void) | null>(null);

    useEffect(() => {
        const worker = new ShortestPathWorker();
        const pending = shortestPathPendingRef.current;
        worker.onmessage = (event: MessageEvent<ShortestPathWorkerResponse>) => {
            const { id, path } = event.data;
            const handlers = pending.get(id);
            if (handlers) {
                pending.delete(id);
                handlers.resolve(path);
            }
        };
        shortestPathWorkerRef.current = worker;
        return () => {
            worker.terminate();
            shortestPathWorkerRef.current = null;
            pending.forEach(({ reject }) => reject(new Error("Worker terminated")));
            pending.clear();
        };
    }, []);

    const runShortestPathWorker = useCallback(
        (request: Omit<ShortestPathWorkerRequest, "id">) =>
            new Promise<Coordinate[] | null>((resolve, reject) => {
                const worker = shortestPathWorkerRef.current;
                if (!worker) {
                    resolve(null);
                    return;
                }
                const id = ++shortestPathRequestIdRef.current;
                shortestPathPendingRef.current.set(id, { resolve, reject });
                worker.postMessage({ id, ...request });
            }),
        []
    );

    const pasteInteractionFuncRef = useRef<((e: MapBrowserEvent) => void) | null>(null);

    const selectedObjectsRef = useRef(selectedObjects);
    useEffect(() => {
        selectedObjectsRef.current = selectedObjects;
    }, [selectedObjects]);
    const previousWorkingLayerRef = useRef(mapWorkingLayer);

    useEffect(() => {
        // Reset add control on working layer change,
        // Otherwise, a different geometry type could be added to a layer
        const previousWorkingLayer = previousWorkingLayerRef.current;
        const didWorkingLayerChange = previousWorkingLayer !== mapWorkingLayer;
        previousWorkingLayerRef.current = mapWorkingLayer;

        if (!didWorkingLayerChange) return;

        const activeInteraction = clickedControl?.interaction;
        const isSplitUnavailable =
            activeInteraction === InteractionType.SPLIT_LINE &&
            (mapWorkingLayer === REPORTS_LAYER_TYPE ||
                currentCommunityLayer?.role === CommunityLayerRoleType.VISU ||
                currentCommunityLayer?.geoservice.featureType !== GeoserviceFeatureTypeProp.LINE);

        if (activeInteraction !== InteractionType.ADD_OBJECT && !isSplitUnavailable) return;

        if (isSplitUnavailable) {
            lastPointedFeat?.unset(FEATURE_TYPE_SELECTED_PROPERTY);
            lastPointedFeat = null;
        }
        if (map && activeInteraction) {
            removeInteractionFromMap(activeInteraction, map);
        }
        setClickedControl(null);
    }, [mapWorkingLayer, clickedControl, currentCommunityLayer, map, setClickedControl]);

    const handleSelectInteraction = useCallback(
        (e: SelectEvent) => {
            const selectedFeatures = e.selected;
            const deselectedFeatures = e.deselected;

            const isUserClick = !!e.mapBrowserEvent;
            if (isUserClick && selectedFeatures.length === 0 && deselectedFeatures.length > 1) {
                deselectedFeatures.forEach((feat) => {
                    feat.set(FEATURE_TYPE_SELECTED_PROPERTY, 1);
                    feat.changed();
                    selectInteraction.getFeatures().push(feat);
                });
                confirmMultipleDeselectionModal.open();
                return;
            }

            selectedFeatures.forEach((feat) => feat.set(FEATURE_TYPE_SELECTED_PROPERTY, 1));
            deselectedFeatures.forEach((feat) => feat.unset(FEATURE_TYPE_SELECTED_PROPERTY));

            const newSelectedObjects = selectInteraction.getFeatures().getArray();
            setClickedMapFeature(newSelectedObjects[0] ?? null);
            setSelectedObjects([...newSelectedObjects]);
        },
        [selectInteraction, confirmMultipleDeselectionModal, setClickedMapFeature, setSelectedObjects]
    );

    const dragInteractionFunc = useCallback(() => {
        const extent = dragInteraction.getGeometry().getExtent();
        if (!extent || !clickableSource) return;

        const selectedFeatures = selectInteraction.getFeatures();
        clickableSource.getFeaturesInExtent(extent).forEach((feature) => {
            if (selectedFeatures.getArray().includes(feature)) return;

            if (!selectInteraction.selectFeature(feature)) {
                selectedFeatures.push(feature);
            }
            feature.set(FEATURE_TYPE_SELECTED_PROPERTY, 1);
            feature.changed();
        });

        const newSelectedObjects = selectedFeatures.getArray();
        setSelectedObjects([...newSelectedObjects]);
        setClickedMapFeature(newSelectedObjects[0] ?? null);
    }, [clickableSource, dragInteraction, selectInteraction, setClickedMapFeature, setSelectedObjects]);

    const handleRemoveInteraction = useCallback(
        (e: SelectEvent) => {
            selectInteraction.clearSelection();
            const features = e.selected;
            const feat = features[0];
            if (!feat) return;

            // Several features under the pointer: let the user choose the one to delete (see ClickableFeaturesModal)
            const clickedCoordinate = e.mapBrowserEvent ? map?.getEventCoordinate(e.mapBrowserEvent.originalEvent as MouseEvent) : undefined;
            const overlappingFeatures = clickedCoordinate ? getSourceFeaturesAtCoordinate(map, clickableLayer, clickedCoordinate) : [];
            if (overlappingFeatures.length > 1) {
                setClickableFeatures(overlappingFeatures.includes(feat) ? overlappingFeatures : [feat, ...overlappingFeatures]);
                return;
            }

            if (currentMapWorkingSource && authoriseContribution(feat, ContributionType.DELETE, initialFeat)) {
                saveContribution(feat, ContributionType.DELETE, initialFeat, mapWorkingLayer);
                currentMapWorkingSource.removeFeature(feat);
            }
        },
        [authoriseContribution, clickableLayer, currentMapWorkingSource, map, selectInteraction, mapWorkingLayer, saveContribution, setClickableFeatures]
    );

    const handleModifyInteraction = useCallback(
        (e: ModifyEvent) => {
            setIsModifying(false);
            const shouldKeepSelectDisabled =
                clickedControl?.interaction === InteractionType.MODIFY || clickedControl?.interaction === InteractionType.TRANSLATE_OBJECT;
            const features = e.features.getArray() as Feature[];
            const feat = features[0] ? getEditedFeature(features[0]) : undefined;
            if (!feat || !initialFeat) {
                initialFeat = null;
                if (!shouldKeepSelectDisabled) {
                    selectInteraction.setActive(true);
                }
                if (clickedControl?.interaction === InteractionType.TRANSLATE_OBJECT) {
                    const dragPan = map
                        ?.getInteractions()
                        .getArray()
                        .find((i) => i instanceof DragPan) as DragPan | undefined;
                    if (dragPan) {
                        dragPan.setActive(true);
                    }
                }
                return;
            }

            const currentGeom = feat.getGeometry();
            const initialGeom = initialFeat.getGeometry();
            const geoservice = currentCommunityLayer?.geoservice;
            const geometryNameColumn = geoservice?.columns.find((column) => column.name === geoservice.geometryName);
            if (geometryNameColumn?.is3d) setFeatNewCoords(feat, initialFeat);

            const currentCoords = (currentGeom as GeometryFeatueParams | null)?.getCoordinates?.();
            const initialCoords = (initialGeom as GeometryFeatueParams | null)?.getCoordinates?.();
            const hasGeometryChanged =
                currentCoords !== undefined && initialCoords !== undefined && JSON.stringify(currentCoords) !== JSON.stringify(initialCoords);

            if (hasGeometryChanged) {
                if (authoriseContribution(feat, ContributionType.MODIFY, initialFeat)) {
                    saveContribution(feat, ContributionType.MODIFY, initialFeat, mapWorkingLayer);
                    void refreshAutomaticFields([feat]);
                } else {
                    restoreFeature(feat, initialFeat);
                }
            }
            initialFeat = null;
            if (!shouldKeepSelectDisabled) {
                selectInteraction.setActive(true);
            }
            if (clickedControl?.interaction === InteractionType.TRANSLATE_OBJECT) {
                const dragPan = map
                    ?.getInteractions()
                    .getArray()
                    .find((i) => i instanceof DragPan) as DragPan | undefined;
                if (dragPan) {
                    dragPan.setActive(true);
                }
            }
        },
        [
            authoriseContribution,
            currentCommunityLayer?.geoservice,
            mapWorkingLayer,
            saveContribution,
            refreshAutomaticFields,
            setIsModifying,
            selectInteraction,
            clickedControl,
            map,
        ]
    );

    const handleModifyInteractionStart = useCallback(
        (e: ModifyEvent) => {
            setIsModifying(true);
            const features = e.features.getArray() as Feature[];
            const feat = features[0] ? getEditedFeature(features[0]) : undefined;
            if (!feat) {
                setIsModifying(false);
                return;
            }
            initialFeat = feat.clone();
            initialFeat.unset(FEATURE_TYPE_EDITING_PROPERTY);

            if (clickedControl?.interaction === InteractionType.TRANSLATE_OBJECT) {
                const dragPan = map
                    ?.getInteractions()
                    .getArray()
                    .find((i) => i instanceof DragPan) as DragPan | undefined;
                if (dragPan) {
                    dragPan.setActive(false);
                }
            }
        },
        [setIsModifying, clickedControl, map]
    );

    const discardDrawRef = useRef(false);

    const handleDrawStartInteraction = useCallback(
        (e: DrawEvent) => {
            const draw = e.target as Draw;
            guardPendingFeatureForm(
                () => {
                    discardDrawRef.current = false;
                },
                () => {
                    discardDrawRef.current = true;
                    setTimeout(() => draw.abortDrawing(), 0);
                }
            );
        },
        [guardPendingFeatureForm]
    );

    const handleDrawInteraction = useCallback(
        (e: DrawEvent) => {
            if (discardDrawRef.current) {
                discardDrawRef.current = false;
                return;
            }
            const feature = e.feature;
            const geoservice = currentCommunityLayer?.geoservice;
            const geometryNameColumn = geoservice?.columns.find((col) => col.name === geoservice.geometryName);
            if (currentMapWorkingSource) {
                // Read the contributions directly from the store
                // Otherwise, it can provide an already used id
                const createdContributions = getCreateContributions();
                addFeatureProperties(feature, geoservice, createdContributions);
                feature.set(FEATURE_TYPE_NEW_PROPERTY, true);
                feature.set(FEATURE_TYPE_PENDING_FORM_PROPERTY, true);
                if (geometryNameColumn?.is3d) setFeatNewCoords(feature);
                if (!authoriseContribution(feature, ContributionType.CREATE)) return;
                // Selected right away (as the form does next) so the first WebGL rebuild already shows it selected
                feature.set(FEATURE_TYPE_SELECTED_PROPERTY, true);
                currentMapWorkingSource.addFeature(feature);
                saveContribution(feature, ContributionType.CREATE, initialFeat, mapWorkingLayer);
                setClickedMapFeature(feature);
            }
        },
        [
            authoriseContribution,
            currentMapWorkingSource,
            currentCommunityLayer?.geoservice,
            getCreateContributions,
            mapWorkingLayer,
            saveContribution,
            setClickedMapFeature,
        ]
    );

    const pasteInteractionFunc = useCallback(
        (e: MapBrowserEvent) => {
            if (!clipboardFeature || !currentMapWorkingSource) return;

            const geoservice = currentCommunityLayer?.geoservice;
            const geometryNameColumn = geoservice?.columns.find((col) => col.name === geoservice.geometryName);

            const pastedFeature = clipboardFeature.clone();
            pastedFeature.unset(FEATURE_TYPE_EDITING_PROPERTY);

            const geometry = pastedFeature.getGeometry() as SimpleGeometry | undefined;
            if (geometry) {
                const extent = geometry.getExtent();
                const centerX = (extent[0] + extent[2]) / 2;
                const centerY = (extent[1] + extent[3]) / 2;
                geometry.translate(e.coordinate[0] - centerX, e.coordinate[1] - centerY);
            }

            const createdContributions = getCreateContributions();
            const sourceFeatureTypeData = pastedFeature.get(FEATURE_TYPE_DATA_PROPERTY);

            if (sourceFeatureTypeData && typeof sourceFeatureTypeData === "object") {
                const nextFeatureTypeData = { ...sourceFeatureTypeData };
                if (geoservice?.idName) {
                    nextFeatureTypeData[`${geoservice.idName}`] = createdContributions.length + 1;
                    pastedFeature.set(`${geoservice.idName}`, createdContributions.length + 1);
                }
                pastedFeature.set(FEATURE_TYPE_DATA_PROPERTY, nextFeatureTypeData);
            } else {
                addFeatureProperties(pastedFeature, geoservice, createdContributions);
            }

            pastedFeature.set(FEATURE_TYPE_NEW_PROPERTY, true);
            pastedFeature.set(FEATURE_TYPE_PENDING_FORM_PROPERTY, true);
            if (geometryNameColumn?.is3d) setFeatNewCoords(pastedFeature);

            if (!authoriseContribution(pastedFeature, ContributionType.CREATE)) return;
            currentMapWorkingSource.addFeature(pastedFeature);
            saveContribution(pastedFeature, ContributionType.CREATE, null, mapWorkingLayer);
            setClickedMapFeature(pastedFeature);
            setSelectedObjects([]);
            setClickedControl(null);
            if (registeredPasteHandlerRef.current) {
                map?.un("singleclick", registeredPasteHandlerRef.current);
                registeredPasteHandlerRef.current = null;
            }
            clipboardFeature = null;
        },
        [
            authoriseContribution,
            currentMapWorkingSource,
            currentCommunityLayer?.geoservice,
            getCreateContributions,
            mapWorkingLayer,
            saveContribution,
            setClickedMapFeature,
            setClickedControl,
            setSelectedObjects,
            map,
        ]
    );

    useEffect(() => {
        pasteInteractionFuncRef.current = pasteInteractionFunc;
    }, [pasteInteractionFunc]);

    const pasteAtCoordinate = useCallback((coordinate?: Coordinate) => {
        if (!coordinate) return;
        pasteInteractionFuncRef.current?.({ coordinate } as MapBrowserEvent);
    }, []);

    const copyInteractionFunc = useCallback((): boolean => {
        const features = selectInteraction.getFeatures().getArray();
        const sourceFeature = features[0] ?? clickedMapFeature;

        if (!sourceFeature) return false;

        if (registeredPasteHandlerRef.current) {
            map?.un("singleclick", registeredPasteHandlerRef.current);
            registeredPasteHandlerRef.current = null;
        }
        clipboardFeature = sourceFeature.clone();

        // Pass the event with the feature through OL
        const stablePasteHandler = (e: MapBrowserEvent) => {
            if (isPickingLinkedObjects()) return;
            pasteInteractionFuncRef.current?.(e);
        };
        map?.on("singleclick", stablePasteHandler);
        registeredPasteHandlerRef.current = stablePasteHandler;
        return true;
    }, [selectInteraction, clickedMapFeature, map]);

    const clearShortestPathStart = useCallback(() => {
        if (shortestPathStartRef.current?.feature) {
            shortestPathStartRef.current.feature.unset(FEATURE_TYPE_SELECTED_PROPERTY);
            shortestPathStartRef.current.feature.changed();
        }
        shortestPathStartRef.current = null;
    }, []);

    /*
    Handles two-click shortest path creation.
    the resulting feature is saved to the working layer as a creation.
     */
    const shortestPathInteractionFunc = useCallback(
        async (e: MapBrowserEvent) => {
            if (!map || !clickableSource || mapWorkingLayer === REPORTS_LAYER_TYPE) return;

            if (!isShortestPathLayer) {
                clearShortestPathStart();
                return;
            }

            if (!isShortestPathReady) {
                addAlertMessage(StatusMessage.warning, t("shortest_path_not_ready"), 3000);
                clearShortestPathStart();
                return;
            }

            if (isComputingShortestPathRef.current) {
                addAlertMessage(StatusMessage.info, t("shortest_path_computing"), 3000);
                return;
            }

            const networkLayerNames = shortestPathNetworkLayerNames.length > 0 ? shortestPathNetworkLayerNames : [mapWorkingLayer];

            const targetFeature = getNearestFeatureAtPixel(map, e.pixel, (layer) => networkLayerNames.includes(layer.get("name")))?.feature ?? null;
            if (!targetFeature) return;

            if (!shortestPathStartRef.current) {
                shortestPathStartRef.current = { feature: targetFeature, coordinate: e.coordinate };
                targetFeature.set(FEATURE_TYPE_SELECTED_PROPERTY, true);
                targetFeature.changed();
                addAlertMessage(StatusMessage.info, t("shortest_path_select_end"), 5000);
                return;
            }

            const startFeature = shortestPathStartRef.current.feature;
            if (startFeature === targetFeature) {
                addAlertMessage(StatusMessage.info, t("shortest_path_same_object"), 2000);
                return;
            }

            const geoservice = currentCommunityLayer?.geoservice;
            if (!currentMapWorkingSource || !geoservice) {
                clearShortestPathStart();
                return;
            }
            if (geoservice.featureType !== GeoserviceFeatureTypeProp.LINE) {
                addAlertMessage(StatusMessage.warning, t("shortest_path_not_supported"), 2000);
                clearShortestPathStart();
                return;
            }

            // Use all loaded wfs features to build the graph
            const allFeatures = networkLayerNames.flatMap((layerName) => {
                const networkLayer = map.getAllLayers().find((l) => l.get("name") === layerName);
                const networkSource = networkLayer?.getSource() as VectorSource | undefined;
                return networkSource?.getFeatures() ?? [];
            });

            const lines: Coordinate[][] = [];
            const startLineIndices: number[] = [];
            const endLineIndices: number[] = [];
            allFeatures.forEach((feature) => {
                const geometry = feature.getGeometry();
                if (!geometry || geometry.getType() !== "LineString") return;
                const coords = (geometry as LineString).getCoordinates();
                if (!coords.length) return;
                const index = lines.length;
                lines.push(coords);
                if (feature === startFeature) startLineIndices.push(index);
                if (feature === targetFeature) endLineIndices.push(index);
            });

            const startRef = shortestPathStartRef.current.coordinate;
            const endRef = e.coordinate;
            const outputSource = currentMapWorkingSource;
            const outputLayerName = mapWorkingLayer;
            isComputingShortestPathRef.current = true;
            const computingAlertId = addAlertMessage(StatusMessage.info, t("shortest_path_computing"), null);

            let pathCoords: Coordinate[] | null;
            try {
                pathCoords = await runShortestPathWorker({ lines, startLineIndices, endLineIndices, startRef, endRef });
            } catch {
                // Worker was terminated : unmount
                return;
            } finally {
                isComputingShortestPathRef.current = false;
                removeAlertMessage(computingAlertId);
            }

            if (!pathCoords || pathCoords.length < 2) {
                addAlertMessage(StatusMessage.error, t("shortest_path_no_path"), 2000);
                clearShortestPathStart();
                return;
            }

            const geometryNameColumn = geoservice.columns.find((col) => col.name === geoservice.geometryName);
            const newFeature = new Feature({ geometry: new LineString(pathCoords) });
            const createContributions = getCreateContributions();

            addFeatureProperties(newFeature, geoservice, createContributions);
            newFeature.set(FEATURE_TYPE_NEW_PROPERTY, true);
            newFeature.set(FEATURE_TYPE_PENDING_FORM_PROPERTY, true);
            if (geometryNameColumn?.is3d) setFeatNewCoords(newFeature);

            if (!authoriseContribution(newFeature, ContributionType.CREATE)) {
                clearShortestPathStart();
                return;
            }
            outputSource.addFeature(newFeature);
            saveContribution(newFeature, ContributionType.CREATE, null, outputLayerName);
            setSelectedObjects([]);
            setClickedMapFeature(newFeature);
            setFeatureTypeMode(FeatureTypeMode.EDIT);

            addAlertMessage(StatusMessage.success, t("shortest_path_created"), 2000);
            clearShortestPathStart();
        },
        [
            map,
            clickableSource,
            mapWorkingLayer,
            shortestPathNetworkLayerNames,
            isShortestPathLayer,
            isShortestPathReady,
            addAlertMessage,
            removeAlertMessage,
            runShortestPathWorker,
            t,
            clearShortestPathStart,
            currentMapWorkingSource,
            currentCommunityLayer?.geoservice,
            getCreateContributions,
            authoriseContribution,
            saveContribution,
            setSelectedObjects,
            setClickedMapFeature,
            setFeatureTypeMode,
        ]
    );

    // Always point to the latest shortest path handler so the stable listener uses fresh state.
    useEffect(() => {
        shortestPathInteractionFuncRef.current = shortestPathInteractionFunc;
    }, [shortestPathInteractionFunc]);

    const registerShortestPathListener = useCallback(() => {
        if (!map) return;
        if (registeredShortestPathHandlerRef.current) {
            map.un("singleclick", registeredShortestPathHandlerRef.current);
            registeredShortestPathHandlerRef.current = null;
        }
        const stableHandler = (e: MapBrowserEvent) => {
            if (isPickingLinkedObjects()) return;
            shortestPathInteractionFuncRef.current?.(e);
        };
        map.on("singleclick", stableHandler);
        registeredShortestPathHandlerRef.current = stableHandler;
    }, [map]);

    const unregisterShortestPathListener = useCallback(() => {
        if (registeredShortestPathHandlerRef.current) {
            map?.un("singleclick", registeredShortestPathHandlerRef.current);
            registeredShortestPathHandlerRef.current = null;
        }
    }, [map]);

    const handleSplitLineInteractionPointer = useCallback(
        (e: MapBrowserEvent) => {
            const pointedFeat = getClosestSourceFeature(map, clickableLayer, e.coordinate);

            if (pointedFeat) {
                if (pointedFeat !== lastPointedFeat) {
                    lastPointedFeat?.unset(FEATURE_TYPE_SELECTED_PROPERTY);
                    pointedFeat?.set(FEATURE_TYPE_SELECTED_PROPERTY, true);
                    lastPointedFeat = pointedFeat;
                }
            } else {
                lastPointedFeat?.unset(FEATURE_TYPE_SELECTED_PROPERTY);
                lastPointedFeat = null;
            }
        },
        [map, clickableLayer]
    );

    const handleSplitLineInteractionEnd = useCallback(
        (e: MapBrowserEvent) => {
            const originalFeat = getClosestSourceFeature(map, clickableLayer, e.coordinate);

            if (originalFeat) {
                const originalFeatGeometry = originalFeat.getGeometry() as GeometryFeatueParams;

                // Only a line made of a single part can be split
                const originalFeatGeometryCoords = getSingleLineCoordinates(originalFeatGeometry);
                if (!originalFeatGeometryCoords || originalFeatGeometryCoords.length < 2) {
                    if (isMultiPartGeometry(originalFeatGeometry)) addAlertMessage(StatusMessage.warning, t("multi_part_not_supported"), 3000);
                    return;
                }

                const initialFeat = originalFeat.clone();
                const createdFeat = originalFeat.clone();
                const createdFeatGeometry = createdFeat.getGeometry() as GeometryFeatueParams;

                const { index: splitIntex, point: newCoords } = getClosestSegment(originalFeatGeometryCoords, e.coordinate);

                const newCoordsOriginal = [...originalFeatGeometryCoords.slice(0, splitIntex + 1), newCoords];
                const newCoordsCreated = [newCoords, ...originalFeatGeometryCoords.slice(splitIntex + 1)];

                // A single-part MultiLineString keeps its type
                const isMultiLine = originalFeatGeometry instanceof MultiLineString;
                originalFeatGeometry?.setCoordinates(isMultiLine ? [newCoordsOriginal] : newCoordsOriginal);
                createdFeatGeometry?.setCoordinates(isMultiLine ? [newCoordsCreated] : newCoordsCreated);

                const idName = currentCommunityLayer?.geoservice.idName;
                if (idName) {
                    const createdId = getCreateContributions().length + 1;
                    createdFeat.set(FEATURE_TYPE_DATA_PROPERTY, {
                        ...createdFeat.get(FEATURE_TYPE_DATA_PROPERTY),
                        [idName]: createdId,
                    });
                    createdFeat.set(idName, createdId);
                }
                createdFeat.set(FEATURE_TYPE_NEW_PROPERTY, true);
                createdFeat.set(FEATURE_TYPE_PENDING_FORM_PROPERTY, true);

                if (
                    !authoriseContribution(originalFeat, ContributionType.MODIFY, initialFeat) ||
                    !authoriseContribution(createdFeat, ContributionType.CREATE)
                ) {
                    restoreFeature(originalFeat, initialFeat);
                    return;
                }

                originalFeat.unset(FEATURE_TYPE_SELECTED_PROPERTY);
                clickableSource.addFeature(createdFeat);

                saveContribution(originalFeat, ContributionType.MODIFY, initialFeat, mapWorkingLayer);
                saveContribution(createdFeat, ContributionType.CREATE, null, mapWorkingLayer);

                setClickedMapFeature(createdFeat);
                void refreshAutomaticFields([originalFeat]);
                setClickedControl(null);
                removeInteractionFromMap(InteractionType.SPLIT_LINE, map!);
            }
        },
        [
            map,
            mapWorkingLayer,
            clickableLayer,
            clickableSource,
            currentCommunityLayer?.geoservice,
            getCreateContributions,
            authoriseContribution,
            saveContribution,
            refreshAutomaticFields,
            setClickedMapFeature,
            setClickedControl,
            addAlertMessage,
            t,
        ]
    );

    // Keep stable handler references so `un()` removes the exact listener and avoids duplicates.
    const selectInteractionFunc = useStableCallback(handleSelectInteraction);
    const removeInteractionFunc = useStableCallback(handleRemoveInteraction);
    const modifyInteractionFuncStart = useStableCallback(handleModifyInteractionStart);
    const modifyInteractionFunc = useStableCallback(handleModifyInteraction);
    const drawStartInteractionFunc = useStableCallback(handleDrawStartInteraction);
    const drawInteractionFunc = useStableCallback(handleDrawInteraction);
    const splitLineInteractionFuncEnd = useStableCallback(handleSplitLineInteractionEnd);
    const splitLineInteractionFuncPointer = useStableCallback(handleSplitLineInteractionPointer);

    const getInteractionByType = useCallback(
        (type: string | null, target: string): CustomInteraction => {
            if (!clickableLayer || !clickableSource) return null;
            let interaction: CustomInteraction;

            selectInteraction.un("select", selectInteractionFunc);
            selectInteraction.un("select", removeInteractionFunc);
            modifyInteraction.un("modifystart", modifyInteractionFuncStart);
            modifyInteraction.un("modifyend", modifyInteractionFunc);
            translateInteraction.un("translatestart", modifyInteractionFuncStart);
            translateInteraction.un("translateend", modifyInteractionFunc);
            drawPointInteraction.un("drawend", drawInteractionFunc);
            drawLineInteraction.un("drawend", drawInteractionFunc);
            drawPolygonInteraction.un("drawend", drawInteractionFunc);
            drawPointInteraction.un("drawstart", drawStartInteractionFunc);
            drawLineInteraction.un("drawstart", drawStartInteractionFunc);
            drawPolygonInteraction.un("drawstart", drawStartInteractionFunc);
            map?.un("singleclick", splitLineInteractionFuncEnd);
            map?.un("pointermove", splitLineInteractionFuncPointer);

            // Any tool other than shortest path must drop the stale shortest-path
            // click listener, otherwise it keeps hijacking SELECT/MODIFY clicks.
            if (type !== InteractionType.SHORTEST_PATH) {
                unregisterShortestPathListener();
            }

            switch (type) {
                case InteractionType.SELECT:
                    interaction = selectInteraction;
                    interaction.on("select", selectInteractionFunc);
                    break;
                case InteractionType.REMOVE:
                    interaction = selectInteraction;
                    interaction.on("select", removeInteractionFunc);
                    break;
                case InteractionType.MODIFY:
                    interaction = modifyInteraction;
                    interaction.on("modifystart", modifyInteractionFuncStart);
                    interaction.on("modifyend", modifyInteractionFunc);
                    break;
                case InteractionType.ADD_OBJECT:
                    interaction = drawPointInteraction;
                    if (target === "line") interaction = drawLineInteraction;
                    if (target === "polygon") interaction = drawPolygonInteraction;
                    interaction.on("drawstart", drawStartInteractionFunc);
                    interaction.on("drawend", drawInteractionFunc);
                    break;
                case InteractionType.TRANSLATE_OBJECT:
                    interaction = translateInteraction;
                    interaction.on("translatestart", modifyInteractionFuncStart);
                    interaction.on("translateend", modifyInteractionFunc);
                    break;
                case InteractionType.SPLIT_LINE:
                    interaction = splitInteraction;
                    map?.on("singleclick", splitLineInteractionFuncEnd);
                    map?.on("pointermove", splitLineInteractionFuncPointer);
                    break;
                case InteractionType.SHORTEST_PATH:
                    registerShortestPathListener();
                    return null;
                default:
                    return null;
            }
            if (interaction) interaction.set("type", type);
            return interaction;
        },
        [
            map,
            clickableLayer,
            clickableSource,
            selectInteraction,
            drawLineInteraction,
            drawPointInteraction,
            drawPolygonInteraction,
            modifyInteraction,
            splitInteraction,
            translateInteraction,
            selectInteractionFunc,
            removeInteractionFunc,
            modifyInteractionFunc,
            modifyInteractionFuncStart,
            drawInteractionFunc,
            drawStartInteractionFunc,
            splitLineInteractionFuncEnd,
            splitLineInteractionFuncPointer,
            registerShortestPathListener,
            unregisterShortestPathListener,
        ]
    );

    const handleClick = useCallback(
        (control: CustomControlItem) => {
            if (control.interaction !== InteractionType.SHORTEST_PATH) {
                clearShortestPathStart();
            }
            if (control.interaction === InteractionType.SEARCH) {
                if (mapWorkingLayer !== REPORTS_LAYER_TYPE) {
                    searchModal.open();
                }
            }
            if (control.interaction === InteractionType.REMOVE) {
                selectInteraction.clearSelection();
            }

            if (control.interaction === InteractionType.EXPORT_IMAGE) {
                exportMapModal.open();
                return;
            }

            if (control.interaction === InteractionType.MERGE_OBJECTS) {
                if (control?.id === clickedControl?.id) {
                    mergeFeatureAttributesModal.close();
                } else {
                    mergeFeatureAttributesModal.open();
                }
                return;
            }
            if (control.interaction !== InteractionType.MODIFY && control.interaction !== InteractionType.TRANSLATE_OBJECT) {
                selectedObjectsRef.current.forEach((feat) => {
                    feat.unset(FEATURE_TYPE_SELECTED_PROPERTY);
                });
            }

            if (clipboardFeature && control.interaction !== InteractionType.COPY_OBJECT) {
                if (registeredPasteHandlerRef.current) {
                    map?.un("singleclick", registeredPasteHandlerRef.current);
                    registeredPasteHandlerRef.current = null;
                }
                clipboardFeature = null;
            }

            if (control.interaction === InteractionType.COPY_OBJECT) {
                if (control?.id === clickedControl?.id) {
                    if (registeredPasteHandlerRef.current) {
                        map?.un("singleclick", registeredPasteHandlerRef.current);
                        registeredPasteHandlerRef.current = null;
                    }
                    clipboardFeature = null;
                    setSelectedObjects([]);
                    setClickedControl(null);
                } else {
                    removeInteractionFromMap(clickedControl?.interaction ?? null, map!);
                    const copyReady = copyInteractionFunc();
                    setClickedControl(copyReady ? control : null);
                }
                return;
            }

            if (control.interaction === InteractionType.SHORTEST_PATH && control?.id !== clickedControl?.id) {
                addAlertMessage(StatusMessage.info, t("shortest_path_select_start", { layers: shortestPathLayerNames.join(", ") }), 5000);
            }

            if (control?.id === clickedControl?.id) {
                setSelectedObjects([]);
                removeInteractionFromMap(control.interaction, map!);
                if (control.interaction === InteractionType.SHORTEST_PATH) {
                    unregisterShortestPathListener();
                }
                clearShortestPathStart();
                if (control.interaction === InteractionType.MODIFY || control.interaction === InteractionType.TRANSLATE_OBJECT) {
                    selectInteraction.setActive(true);
                }
            } else {
                removeInteractionFromMap(clickedControl?.interaction ?? null, map!);

                if (
                    (clickedControl?.interaction === InteractionType.MODIFY || clickedControl?.interaction === InteractionType.TRANSLATE_OBJECT) &&
                    control.interaction !== InteractionType.MODIFY &&
                    control.interaction !== InteractionType.TRANSLATE_OBJECT
                ) {
                    selectInteraction.setActive(true);
                }

                if (control.interaction === InteractionType.MODIFY) {
                    modifyFeatures.clear();
                    const featsToModify = selectedObjectsRef.current.length > 0 ? selectedObjectsRef.current : clickedMapFeature ? [clickedMapFeature] : [];
                    featsToModify.forEach((feat) => {
                        modifyFeatures.push(feat);
                    });
                    selectInteraction.setActive(false);
                }

                if (control.interaction === InteractionType.TRANSLATE_OBJECT && selectedObjectsRef.current.length > 0) {
                    translateFeatures.clear();
                    selectedObjectsRef.current.forEach((feat) => {
                        translateFeatures.push(feat);
                    });
                    selectInteraction.setActive(false);
                }

                if (control.interaction === InteractionType.SELECT && mapWorkingLayer === REPORTS_LAYER_TYPE) return;

                const interaction = getInteractionByType(control.interaction, control.target);
                addInteractionToMap(interaction, map!);
            }
        },
        [
            map,
            mapWorkingLayer,
            clickedControl,
            clickedMapFeature,
            selectInteraction,
            modifyFeatures,
            translateFeatures,
            searchModal,
            mergeFeatureAttributesModal,
            getInteractionByType,
            copyInteractionFunc,
            setSelectedObjects,
            setClickedControl,
            exportMapModal,
            clearShortestPathStart,
            addAlertMessage,
            shortestPathLayerNames,
            t,
            unregisterShortestPathListener,
        ]
    );

    const deleteSelectedObjects = useCallback(
        (features: Feature[]) => {
            if (!currentMapWorkingSource) return;
            features.forEach((feat) => {
                if (!authoriseContribution(feat, ContributionType.DELETE, feat)) return;
                saveContribution(feat, ContributionType.DELETE, feat, mapWorkingLayer);
                currentMapWorkingSource.removeFeature(feat);
                feat.unset(FEATURE_TYPE_SELECTED_PROPERTY);
            });
            setSelectedObjects([]);
            setClickedMapFeature(null);
        },
        [authoriseContribution, currentMapWorkingSource, mapWorkingLayer, saveContribution, setSelectedObjects, setClickedMapFeature]
    );

    const mergeInteractionFunc = useCallback(
        (customData: Record<string, unknown>, keepIndex: MergeKeepIndex) => {
            if (selectedObjects.length !== 2) {
                mergeFeatureAttributesModal.close();
                return;
            }
            const featureType = currentCommunityLayer?.geoservice.featureType;
            if (!featureType || featureType === GeoserviceFeatureTypeProp.POINT || !currentMapWorkingSource) {
                mergeFeatureAttributesModal.close();
                return;
            }

            // The feature whose id was chosen is modified, the other one is deleted
            const featToKeep = selectedObjects[keepIndex];
            const featToDelete = selectedObjects[keepIndex === 0 ? 1 : 0];

            const mergedGeometry = mergeFeatureGeometries(featToKeep, featToDelete, featureType);
            if (!mergedGeometry) {
                const hasMultiPart = isMultiPartGeometry(featToKeep.getGeometry()) || isMultiPartGeometry(featToDelete.getGeometry());
                addAlertMessage(StatusMessage.warning, t(hasMultiPart ? "multi_part_not_supported" : "merge_not_adjacent"), 3000);
                mergeFeatureAttributesModal.close();
                return;
            }

            // Clone before any modifications
            const initialFeatToKeep = featToKeep.clone();
            const initialFeatToDelete = featToDelete.clone();

            const idName = currentCommunityLayer?.geoservice.idName;
            const originalKeepData = featToKeep.get(FEATURE_TYPE_DATA_PROPERTY) as Record<string, unknown> | undefined;
            const dataToApply: Record<string, unknown> = { ...customData };
            if (originalKeepData) {
                if (idName) dataToApply[idName] = originalKeepData[idName];
                if (FEATURE_TYPE_FINGERPRINT_COLUMN in originalKeepData) {
                    dataToApply[FEATURE_TYPE_FINGERPRINT_COLUMN] = originalKeepData[FEATURE_TYPE_FINGERPRINT_COLUMN];
                } else {
                    delete dataToApply[FEATURE_TYPE_FINGERPRINT_COLUMN];
                }
            }

            featToKeep.setGeometry(mergedGeometry);
            featToKeep.set(FEATURE_TYPE_DATA_PROPERTY, dataToApply);

            if (
                !authoriseContribution(featToKeep, ContributionType.MODIFY, initialFeatToKeep) ||
                !authoriseContribution(featToDelete, ContributionType.DELETE, initialFeatToDelete)
            ) {
                restoreFeature(featToKeep, initialFeatToKeep);
                return;
            }

            saveContribution(featToKeep, ContributionType.MODIFY, initialFeatToKeep, mapWorkingLayer);
            saveContribution(featToDelete, ContributionType.DELETE, initialFeatToDelete, mapWorkingLayer);
            featToDelete.unset(FEATURE_TYPE_SELECTED_PROPERTY);
            currentMapWorkingSource.removeFeature(featToDelete);

            selectInteraction.getFeatures().clear();
            selectInteraction.getFeatures().push(featToKeep);
            setSelectedObjects([featToKeep]);
            setClickedMapFeature(featToKeep);
            void refreshAutomaticFields([featToKeep]);
            setClickedControl(null);
            mergeFeatureAttributesModal.close();
        },
        [
            selectedObjects,
            currentCommunityLayer?.geoservice.featureType,
            currentCommunityLayer?.geoservice.idName,
            currentMapWorkingSource,
            selectInteraction,
            authoriseContribution,
            saveContribution,
            refreshAutomaticFields,
            mapWorkingLayer,
            setSelectedObjects,
            setClickedMapFeature,
            setClickedControl,
            addAlertMessage,
            mergeFeatureAttributesModal,
            t,
        ]
    );

    useEffect(() => {
        return () => {
            if (registeredPasteHandlerRef.current) {
                map?.un("singleclick", registeredPasteHandlerRef.current);
                registeredPasteHandlerRef.current = null;
            }
            unregisterShortestPathListener();
            clipboardFeature = null;
            clearShortestPathStart();
        };
    }, [map, clearShortestPathStart, unregisterShortestPathListener]);

    useEffect(() => {
        if (!map) return;

        const pasteHandler = (event: Event | BaseEvent) => {
            const coordinate = (event as BaseEvent & { coordinate?: Coordinate }).coordinate;
            if (!coordinate || isPickingLinkedObjects()) return;
            pasteAtCoordinate(coordinate);
        };

        const copyHandler = (event: Event | BaseEvent) => {
            const feature = (event as BaseEvent & { feature?: Feature }).feature;
            if (!feature) return;

            if (registeredPasteHandlerRef.current) {
                map.un("singleclick", registeredPasteHandlerRef.current);
                registeredPasteHandlerRef.current = null;
            }

            clipboardFeature = feature.clone();

            const stablePasteHandler = (e: MapBrowserEvent) => {
                if (isPickingLinkedObjects()) return;
                pasteInteractionFuncRef.current?.(e);
            };
            map.on("singleclick", stablePasteHandler);
            registeredPasteHandlerRef.current = stablePasteHandler;
        };

        const removeVertexHandler = (event: Event | BaseEvent) => {
            const { coordinate, feature } = event as BaseEvent & { coordinate?: Coordinate; feature?: Feature };
            if (
                isPickingLinkedObjects() ||
                !coordinate ||
                !feature ||
                clickedControl?.interaction !== InteractionType.MODIFY ||
                !modifyFeatures.getArray().includes(feature)
            )
                return;

            const targetModifyInteraction = new Modify({ features: new Collection([feature]) });
            targetModifyInteraction.on("modifystart", modifyInteractionFuncStart);
            targetModifyInteraction.on("modifyend", modifyInteractionFunc);
            map.addInteraction(targetModifyInteraction);
            try {
                targetModifyInteraction.removePoint(coordinate);
            } finally {
                map.removeInteraction(targetModifyInteraction);
                targetModifyInteraction.un("modifystart", modifyInteractionFuncStart);
                targetModifyInteraction.un("modifyend", modifyInteractionFunc);
            }
        };

        map.addEventListener("custom-paste", pasteHandler);
        map.addEventListener("custom-copy", copyHandler);
        map.addEventListener("custom-remove-vertex", removeVertexHandler);

        return () => {
            map.removeEventListener("custom-paste", pasteHandler);
            map.removeEventListener("custom-copy", copyHandler);
            map.removeEventListener("custom-remove-vertex", removeVertexHandler);
        };
    }, [clickedControl?.interaction, map, modifyFeatures, modifyInteractionFunc, modifyInteractionFuncStart, pasteAtCoordinate]);

    useEffect(() => {
        selectedObjects.forEach((feat) => {
            feat.set(FEATURE_TYPE_SELECTED_PROPERTY, true);
            feat.changed();
        });

        return () => {
            selectedObjects.forEach((feat) => {
                feat.unset(FEATURE_TYPE_SELECTED_PROPERTY);
                feat.changed();
            });
        };
    }, [selectedObjects]);

    useEffect(() => {
        if (clickedControl?.interaction !== InteractionType.SHORTEST_PATH) {
            clearShortestPathStart();
        }
    }, [clickedControl?.interaction, clearShortestPathStart]);

    return {
        selectInteractionFunc,
        dragInteractionFunc,
        removeInteractionFunc,
        modifyInteractionFunc,
        modifyInteractionFuncStart,
        drawInteractionFunc,
        copyInteractionFunc,
        shortestPathInteractionFunc,
        pasteInteractionFunc,
        splitLineInteractionFuncEnd,
        splitLineInteractionFuncPointer,
        getInteractionByType,
        handleClick,
        deleteSelectedObjects,
        mergeInteractionFunc,
    };
};

export default useGetInteractionsFuncs;
