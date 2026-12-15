import { useEffect, useCallback, useMemo, memo, useRef } from "react";
import { useCommunityStore, useLocalStorageStore, useMapStore, useContributionStore, useModalStore } from "@/store";

import { REPORTS_LAYER_TYPE } from "@/constants/reports/utils";
import { useTranslation } from "@/i18n";
import Select from "@codegouvfr/react-dsfr/Select";
import { useIsModalOpen } from "@codegouvfr/react-dsfr/Modal/useIsModalOpen";
import Tooltip from "@mui/material/Tooltip";
import Fade from "@mui/material/Fade";
import { CommunityLayerRoleType, StatusMessage } from "@/constants/communities/types";
import MapOverlayPortal from "@/components/Layout/MapOverlayPortal";
import { MapOverlaySlot } from "@/constants/navigation/mapOverlaySlots";
import { getLinkColumns } from "@/constants/working-layer/utils";
import useShowMapLayer from "@/hooks/navigation/layers/useShowMapLayer";

const LINKED_LAYER_ALERT_TIMEOUT = 10000;

const WorkingLayerControl = () => {
    const { community, mapLayers, communityLayers, addAlertMessage } = useCommunityStore();
    const { map, mapWorkingLayer, showMapWorkingLayerSelect, setMapWorkingLayer, setShowMapWorkingLayerSelect } = useMapStore();
    const { localStorageData, setLocalStorage } = useLocalStorageStore();
    const { selectedObjects } = useContributionStore();
    const { confirmMultipleDeselectionModal } = useModalStore();

    const { t } = useTranslation({ WorkingLayerControl });

    // Shown once per working layer, so that the user can hide them again
    const linkedLayersShown = useRef<{ workingLayer: string; tables: Set<number> }>({ workingLayer: "", tables: new Set() });

    const reportLayer = useMemo(() => mapLayers.find((layer) => layer.name === REPORTS_LAYER_TYPE), [mapLayers]);

    const workingLayers = useMemo(() => {
        const layers = mapLayers
            ?.filter((l) => l !== reportLayer)
            .map((layer) => {
                const communityLayer = communityLayers?.find((lr) => lr?.geoservice?.layer === layer.name);
                return {
                    value: layer.name,
                    label: `${layer.title} ${communityLayer?.role === CommunityLayerRoleType.VISU ? `[${t("read_only")}]` : ""}`,
                };
            })
            .sort((l1, l2) => l1.label.localeCompare(l2.label));
        if (reportLayer) layers.push({ value: reportLayer?.name, label: reportLayer?.title });
        return layers;
    }, [mapLayers, reportLayer, communityLayers, t]);

    const { showLayer, refreshLayerSwitcherState } = useShowMapLayer();

    const layerSwitcherButton = document.querySelector("button[id^='GPshowLayersListPicto-']");

    const handleLayerSwitcherClick = useCallback(() => {
        if (layerSwitcherButton?.getAttribute("aria-pressed") === "true") {
            setShowMapWorkingLayerSelect(false);
        } else {
            setShowMapWorkingLayerSelect(true);
        }
    }, [layerSwitcherButton, setShowMapWorkingLayerSelect]);

    const handleLayerSwitcherMouseOver = useCallback(() => {
        if (layerSwitcherButton?.getAttribute("aria-pressed") === "false") {
            setShowMapWorkingLayerSelect(false);
        }
    }, [layerSwitcherButton, setShowMapWorkingLayerSelect]);

    const handleLayerSwitcherMouseLeave = useCallback(() => {
        if (layerSwitcherButton?.getAttribute("aria-pressed") === "false") {
            setShowMapWorkingLayerSelect(true);
        }
    }, [layerSwitcherButton, setShowMapWorkingLayerSelect]);

    useEffect(() => {
        if (!mapWorkingLayer && workingLayers[0]) {
            let initWorkingLayer = localStorageData?.activeLayer;
            if (!initWorkingLayer) initWorkingLayer = workingLayers[0].value;
            setMapWorkingLayer(initWorkingLayer);
        }
    }, [mapWorkingLayer, workingLayers, localStorageData, setMapWorkingLayer]);

    useEffect(() => {
        if (!mapWorkingLayer || !map) return;

        const mapLayer = map
            .getLayers()
            .getArray()
            .find((layer) => layer.get("name") === mapWorkingLayer || layer.get("type") === mapWorkingLayer);

        if (!mapLayer) return;

        showLayer(mapLayer);

        refreshLayerSwitcherState();
    }, [showLayer, map, mapWorkingLayer, refreshLayerSwitcherState]);

    useEffect(() => {
        if (!map || !mapWorkingLayer) return;

        if (linkedLayersShown.current.workingLayer !== mapWorkingLayer) {
            linkedLayersShown.current = { workingLayer: mapWorkingLayer, tables: new Set() };
        }
        const shownTables = linkedLayersShown.current.tables;

        const workingGeoservice = communityLayers?.find((layer) => layer?.geoservice?.layer === mapWorkingLayer)?.geoservice;
        let hasShownLayer = false;

        getLinkColumns(workingGeoservice?.columns).forEach((column) => {
            const targetTable = column.target_table;
            if (shownTables.has(targetTable.id)) return;

            // Not added to the map yet: retried when mapLayers changes
            const targetMapLayer = mapLayers.find((layer) => layer.source.get("table") === targetTable.id);
            if (!targetMapLayer) return;

            shownTables.add(targetTable.id);
            showLayer(targetMapLayer.source);
            hasShownLayer = true;

            addAlertMessage(
                StatusMessage.info,
                t("linked_layer", { layer: workingGeoservice?.title ?? mapWorkingLayer, linkedLayer: targetMapLayer.title, attribute: column.title }),
                LINKED_LAYER_ALERT_TIMEOUT
            );
        });

        if (hasShownLayer) refreshLayerSwitcherState();
    }, [map, mapWorkingLayer, mapLayers, communityLayers, showLayer, refreshLayerSwitcherState, addAlertMessage, t]);

    useEffect(() => {
        if (layerSwitcherButton) {
            layerSwitcherButton.addEventListener("click", handleLayerSwitcherClick);
            layerSwitcherButton.addEventListener("mouseover", handleLayerSwitcherMouseOver);
            layerSwitcherButton.addEventListener("mouseleave", handleLayerSwitcherMouseLeave);
        }
        return () => {
            if (layerSwitcherButton) {
                layerSwitcherButton.removeEventListener("click", handleLayerSwitcherClick);
                layerSwitcherButton.removeEventListener("mouseover", handleLayerSwitcherMouseOver);
                layerSwitcherButton.removeEventListener("mouseleave", handleLayerSwitcherMouseLeave);
            }
        };
    }, [layerSwitcherButton, handleLayerSwitcherClick, handleLayerSwitcherMouseOver, handleLayerSwitcherMouseLeave]);

    const pendingLayerChange = useRef<(() => void) | null>(null);

    const applyWorkingLayerChange = useCallback(
        (value: string) => {
            if (!community) return;
            if (localStorageData) {
                const newLocalData = { ...localStorageData, activeLayer: value };
                setLocalStorage(community?.name, newLocalData);
            }
            setMapWorkingLayer(value);
            if (useContributionStore.getState().contributions.length > 0) {
                addAlertMessage(StatusMessage.warning, t("unsaved_contributions"), 5000);
            }
        },
        [community, localStorageData, setLocalStorage, setMapWorkingLayer, addAlertMessage, t]
    );

    const handleWorkingLayerChange = useCallback(
        (value: string) => {
            if (selectedObjects.length > 1) {
                pendingLayerChange.current = () => applyWorkingLayerChange(value);
                confirmMultipleDeselectionModal.open();
                return;
            }

            applyWorkingLayerChange(value);
        },
        [selectedObjects.length, applyWorkingLayerChange, confirmMultipleDeselectionModal]
    );

    useEffect(() => {
        if (pendingLayerChange.current && selectedObjects.length === 0) {
            pendingLayerChange.current();
            pendingLayerChange.current = null;
        }
    }, [selectedObjects]);

    useIsModalOpen(confirmMultipleDeselectionModal, {
        onConceal: () => {
            if (pendingLayerChange.current && selectedObjects.length > 0) {
                pendingLayerChange.current = null;
            }
        },
    });

    if (!showMapWorkingLayerSelect) return null;

    return (
        <MapOverlayPortal slot={MapOverlaySlot.WORKING_LAYER}>
            <Tooltip placement="left" arrow title={t("working_layer")} slots={{ transition: Fade }} enterDelay={0} leaveDelay={0}>
                <div className="map-toolbar-bottom-select">
                    <Select
                        label=""
                        nativeSelectProps={{
                            value: mapWorkingLayer,
                            onChange: (e) => handleWorkingLayerChange(e.target.value),
                        }}
                    >
                        {workingLayers?.map((option, index) => (
                            <option key={`working-layer-${index}`} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </Select>
                    <div className="separator"></div>
                </div>
            </Tooltip>
        </MapOverlayPortal>
    );
};

export default memo(WorkingLayerControl);
