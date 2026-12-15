import { memo, useCallback, useEffect, useRef } from "react";
import { useIsModalOpen } from "@codegouvfr/react-dsfr/Modal/useIsModalOpen";
import ButtonControl from "./ButtonControl";
import { useContributionStore, useMapStore, useModalStore } from "@/store";
import AllReportsControl from "./AllReportsControl";
import { useTranslation } from "@/i18n";
import useCustomControlsList from "@/hooks/navigation/controls/useCustomControlsList";
import CenterReportControl from "./CenterReportControl";
import AddOrRemoveSnapInteraction from "./interactions/AddOrRemoveSnapInteraction";
import useGetInteractionsFuncs from "@/hooks/navigation/controls/useGetInteractionsFuncs";
import AddOrRemoveMapControlInteraction from "./interactions/AddOrRemoveMapControlInteraction";
import LinkedObjectPickInteraction from "./interactions/LinkedObjectPickInteraction";
import useGetInteractions from "@/hooks/navigation/controls/useGetInteractions";
import { CustomControlItem, InteractionType } from "@/constants/communities/types";
import { FeatureTypeFormActionMode } from "@/constants/contributions/types";
import { FEATURE_TYPE_SELECTED_PROPERTY } from "@/constants";
import ConfirmMultipleDeselection from "./ConfirmMultipleDeselection";
import ConfirmMultipleObjectsActionModal from "@/features/working-layer/forms/ConfirmMultipleObjectsActionModal";
import MergeFeatureAttributesModal from "@/features/working-layer/forms/MergeFeatureAttributesModal";
import { MergeKeepIndex } from "@/constants/contributions/types";
import SearchObjectsModal from "@/features/working-layer/modal/searchObjects/SearchObjectsModal";
import ExportMapModal from "./ExportMapModal";
import NamedPositionModal from "../NamedPositionModal";
import useKeyEvent from "@/hooks/useKeyEvent";
import MapOverlayPortal from "@/components/Layout/MapOverlayPortal";
import { MapOverlaySlot } from "@/constants/navigation/mapOverlaySlots";

const CustomControls = () => {
    const { map, mapWorkingLayer, clickedControl, setClickedControl, setWorkingLayerDrawerOpened, setClickedMapFeature, workingLayerDrawerOpened } =
        useMapStore();
    const { selectedObjects, setSelectedObjects } = useContributionStore();
    const { confirmMultipleDeselectionModal, confirmMultipleObjectsActionModal } = useModalStore();

    const { t } = useTranslation({ CustomControls });

    const controlsList = useCustomControlsList(t);

    const interactions = useGetInteractions();
    const interactionsFuncs = useGetInteractionsFuncs(interactions);
    const pendingControlChange = useRef<CustomControlItem | null>(null);

    useEffect(() => {
        const selectControl = controlsList.find((c) => c.interaction === InteractionType.SELECT);
        if (clickedControl?.interaction === InteractionType.SELECT && selectControl?.disabled) {
            setClickedControl(null);
        }
    }, [controlsList, clickedControl, setClickedControl]);

    // Activate the select tool once on landing, as soon as the toolbar is ready
    const hasAutoActivatedSelect = useRef(false);
    useEffect(() => {
        if (hasAutoActivatedSelect.current || !map || !mapWorkingLayer) return;
        const selectControl = controlsList.find((c) => c.interaction === InteractionType.SELECT);
        if (!selectControl || selectControl.disabled) return;
        hasAutoActivatedSelect.current = true;
        if (!clickedControl) setClickedControl(selectControl);
    }, [controlsList, clickedControl, map, mapWorkingLayer, setClickedControl]);

    useEffect(() => {
        if (selectedObjects.length === 0) {
            interactions.selectInteraction.clearSelection();
        }
    }, [selectedObjects, interactions.selectInteraction]);

    const clickToolButton = useCallback(() => {
        if (!clickedControl || clickedControl.disabled || !clickedControl.target) return;
        // Only delegate to embedded geopf buttons for tools with no OL interaction (measure tools) or CREATE_REPORT
        if (clickedControl.interaction !== null && clickedControl.interaction !== InteractionType.CREATE_REPORT) return;

        const controlButton = document.querySelector(`button[id^='${clickedControl.target}']`) as HTMLButtonElement | null;
        if (controlButton) {
            controlButton.click();
            if (controlButton.classList.contains("active")) {
                setClickedControl(null);
            }
        }
    }, [clickedControl, setClickedControl]);

    const onConfirm = useCallback(
        (control: CustomControlItem) => {
            interactionsFuncs.handleClick(control);
            if (
                control.interaction !== InteractionType.MODIFY &&
                control.interaction !== InteractionType.TRANSLATE_OBJECT &&
                control.interaction !== InteractionType.COPY_OBJECT &&
                control.interaction !== InteractionType.MERGE_OBJECTS
            ) {
                interactions.selectInteraction.clearSelection();
                selectedObjects.forEach((feat) => {
                    feat.unset(FEATURE_TYPE_SELECTED_PROPERTY);
                });
                setSelectedObjects([]);
                setWorkingLayerDrawerOpened(false);
                setClickedMapFeature(null);
            }

            setClickedControl(control?.id === clickedControl?.id ? null : control);
            pendingControlChange.current = null;
        },
        [
            interactionsFuncs,
            interactions,
            selectedObjects,
            clickedControl,
            setSelectedObjects,
            setClickedControl,
            setClickedMapFeature,
            setWorkingLayerDrawerOpened,
        ]
    );

    const onClick = useCallback(
        (control: CustomControlItem) => {
            if (control.disabled) return;

            if (clickedControl?.interaction === InteractionType.SELECT && selectedObjects.length > 1 && control.interaction !== InteractionType.MERGE_OBJECTS) {
                pendingControlChange.current = control;
                confirmMultipleDeselectionModal.open();
                return;
            }
            onConfirm(control);
        },
        [clickedControl, selectedObjects, confirmMultipleDeselectionModal, onConfirm]
    );

    useEffect(() => {
        clickToolButton();
        return () => {
            clickToolButton();
        };
    }, [clickToolButton]);

    const handleConfirmDeleteMultiple = useCallback(() => {
        confirmMultipleObjectsActionModal.close();
        if (selectedObjects.length === 0) return;
        interactionsFuncs.deleteSelectedObjects(selectedObjects);
    }, [confirmMultipleObjectsActionModal, interactionsFuncs, selectedObjects]);

    const handleConfirmUnSelectMultiple = () => {
        interactions.selectInteraction.clearSelection();
        selectedObjects.forEach((feat) => {
            feat.unset(FEATURE_TYPE_SELECTED_PROPERTY);
            feat.changed();
        });
        setSelectedObjects([]);
        setClickedMapFeature(null);
        confirmMultipleDeselectionModal.close();

        if (pendingControlChange.current) {
            const control = pendingControlChange.current;
            pendingControlChange.current = null;
            onConfirm(control);
        }
    };

    const handleConfirmMerge = useCallback(
        (customData: Record<string, unknown>, keepIndex: MergeKeepIndex) => {
            interactionsFuncs.mergeInteractionFunc(customData, keepIndex);
        },
        [interactionsFuncs]
    );

    const isEditableTarget = useCallback((target: EventTarget | null) => {
        return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable);
    }, []);

    useIsModalOpen(confirmMultipleDeselectionModal, {
        onConceal: () => {
            pendingControlChange.current = null;
        },
    });

    useIsModalOpen(confirmMultipleDeselectionModal, {
        onConceal: () => {
            pendingControlChange.current = null;
        },
    });

    useKeyEvent(
        "keydown",
        useCallback(
            (e: KeyboardEvent) => {
                if (e.key === "Delete") {
                    if (isEditableTarget(e.target)) return;

                    const deleteControl = controlsList.find((control) => control.interaction === InteractionType.REMOVE);
                    if (!deleteControl || deleteControl.disabled) return;

                    if (selectedObjects.length > 1) {
                        confirmMultipleObjectsActionModal.open();
                        return;
                    }

                    const targetFeature = selectedObjects[0] ?? null;
                    if (targetFeature) {
                        interactionsFuncs.deleteSelectedObjects([targetFeature]);
                    }
                    return;
                }

                if (e.key !== "Escape") return;
                if (workingLayerDrawerOpened) {
                    setClickedMapFeature(null);
                    return;
                }
                if (clickedControl) {
                    if (clickedControl.interaction === InteractionType.SELECT && selectedObjects.length > 1) {
                        return;
                    }
                    if (clickedControl.target) {
                        const controlButton = document.querySelector(`button[id^='${clickedControl.target}']`) as HTMLButtonElement;
                        if (controlButton?.classList.contains("active")) {
                            controlButton.click();
                        }
                    }
                    setClickedControl(null);
                }
            },
            [
                clickedControl,
                setClickedControl,
                selectedObjects,
                workingLayerDrawerOpened,
                setClickedMapFeature,
                controlsList,
                confirmMultipleObjectsActionModal,
                interactionsFuncs,
                isEditableTarget,
            ]
        )
    );

    return (
        <>
            <MapOverlayPortal slot={MapOverlaySlot.CUSTOM_CONTROLS}>
                <div className="custom-controls">
                    <div className="control-btns">
                        {controlsList.map((control) => {
                            return <ButtonControl key={`custom-control-${control.id}`} control={control} onClick={onClick} />;
                        })}
                    </div>
                    <div className="all-reports-btn">
                        <AllReportsControl />
                    </div>
                    <CenterReportControl />
                </div>
            </MapOverlayPortal>
            <AddOrRemoveMapControlInteraction {...interactionsFuncs} {...interactions} />
            <AddOrRemoveSnapInteraction {...interactions} />
            <LinkedObjectPickInteraction />
            <ConfirmMultipleDeselection onConfirm={handleConfirmUnSelectMultiple} />
            <SearchObjectsModal />
            <ConfirmMultipleObjectsActionModal action={FeatureTypeFormActionMode.DELETE} onConfirm={handleConfirmDeleteMultiple} />
            <MergeFeatureAttributesModal onConfirm={handleConfirmMerge} />
            <ExportMapModal />
            <NamedPositionModal />
        </>
    );
};

export default memo(CustomControls);
