import { useEffect, useMemo, useCallback, useState, memo } from "react";

import { EventTypes } from "ol/Observable";
import { useContributionStore, useMapStore } from "@/store";
import VectorSource from "ol/source/Vector";
import VectorLayer from "ol/layer/Vector";
import WebGLVectorLayer from "ol/layer/WebGLVector";

import {
    FEATURE_TYPE_DATA_PROPERTY,
    FEATURE_TYPE_GEOSERVICE_PROPERTY,
    FEATURE_TYPE_NEW_PROPERTY,
    FEATURE_TYPE_PENDING_FORM_PROPERTY,
    FEATURE_TYPE_SELECTED_PROPERTY,
} from "@/constants";

import { FeatureTypeMode } from "@/constants/contributions/types";

import { CommunityGeoservice, FeatureTypeColumn } from "@/constants/communities/types";
import { useFeatureTypeValidation } from "@/hooks/working-layer/useFeatureTypeValidation";
import { useFeatureTypeForm } from "@/hooks/working-layer/useFeatureTypeForm";
import { useLinkedObjectsValidation } from "@/hooks/working-layer/useLinkedObjectsValidation";
import { useFeatureTypeActions } from "@/hooks/working-layer/useFeatureTypeActions";
import { FeatureTypeFormHeader } from "./FeatureTypeFormHeader";
import { FeatureTypeFormFields } from "./FeatureTypeFormFields";
import { FeatureTypeFormActions } from "./FeatureTypeFormActions";
import { FeatureTypeFormAutomatic } from "./FeatureTypeFormAutomatic";
import { useFeatureFormGuard } from "@/hooks/working-layer/useFeatureFormGuard";
import { useTranslation } from "@/i18n";

interface PointDataProps {
    [key: string]: string | number | null;
}

interface EditFeatureTypeFormProps {
    isEditAuthorised?: boolean;
    onClose?: () => void;
}

const EditFeatureTypeForm = ({ isEditAuthorised, onClose }: EditFeatureTypeFormProps) => {
    const { map, mapSwitcher, clickedMapFeature, mapWorkingLayer, setClickedMapFeature, setWorkingLayerDrawerOpened } = useMapStore();
    const { selectedObjects, setSelectedObjects, setFeatureTypeMode, columnsToModify, setColumnsToModify, setPendingFeatureFormValidator } =
        useContributionStore();

    const { t } = useTranslation({ EditFeatureTypeForm });
    const { guard } = useFeatureFormGuard();

    const pointData: PointDataProps = clickedMapFeature?.get(FEATURE_TYPE_DATA_PROPERTY);
    const geoserviceData: CommunityGeoservice = clickedMapFeature?.get(FEATURE_TYPE_GEOSERVICE_PROPERTY);
    const columns: FeatureTypeColumn[] = useMemo(() => clickedMapFeature?.get(FEATURE_TYPE_GEOSERVICE_PROPERTY).columns || [], [clickedMapFeature]);
    const isNewFeature = useMemo(() => clickedMapFeature && clickedMapFeature?.get(FEATURE_TYPE_NEW_PROPERTY), [clickedMapFeature]);
    const hasPendingForm = clickedMapFeature?.get(FEATURE_TYPE_PENDING_FORM_PROPERTY) === true;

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

    const { validationErrors, setValidationErrors, validateField, validateAll } = useFeatureTypeValidation();

    const { formData, manualLinkedIds, updateField } = useFeatureTypeForm(pointData, columns, validateField, setValidationErrors);

    const { linkErrors, missingLinkedIds, isCheckingLinks, validateLinks } = useLinkedObjectsValidation(columns, formData, manualLinkedIds);

    // A field constraint error takes precedence over an unknown linked object
    const fieldErrors = useMemo(() => {
        const errors = { ...validationErrors };
        Object.entries(linkErrors).forEach(([name, error]) => {
            errors[name] = errors[name] || error;
        });
        return errors;
    }, [validationErrors, linkErrors]);

    const validateAllWithLinks = useCallback(
        (columnsToValidate: FeatureTypeColumn[], data: typeof formData) => {
            const isValid = validateAll(columnsToValidate, data);
            return validateLinks(columnsToValidate) && isValid;
        },
        [validateAll, validateLinks]
    );

    const columnsToValidate = useMemo(() => (selectedObjects.length > 1 ? columnsToModify : columns), [selectedObjects.length, columnsToModify, columns]);

    const [isCalculatingAutomatic, setIsCalculatingAutomatic] = useState(false);

    const handleAutomaticFieldsCalculated = useCallback(
        (fields: Record<string, string | number>) => {
            Object.entries(fields).forEach(([name, value]) => {
                const col = columns.find((c) => c.name === name);
                if (col) {
                    updateField(name, value, col);
                }
            });
        },
        [columns, updateField]
    );

    const handleCancel = useCallback(() => {
        selectedObjects.forEach((feat) => {
            feat.unset(FEATURE_TYPE_SELECTED_PROPERTY);
            feat.changed();
        });
        setSelectedObjects([]);
        setColumnsToModify([]);
        setClickedMapFeature(null);
        setWorkingLayerDrawerOpened(false);
        setFeatureTypeMode(FeatureTypeMode.VIEW);
    }, [selectedObjects, setClickedMapFeature, setWorkingLayerDrawerOpened, setFeatureTypeMode, setSelectedObjects, setColumnsToModify]);

    const handleSuccess = useCallback(() => {
        selectedObjects.forEach((feat) => {
            feat.unset(FEATURE_TYPE_SELECTED_PROPERTY);
            feat.changed();
        });
        setSelectedObjects([]);
        setColumnsToModify([]);
        setClickedMapFeature(null);
        setWorkingLayerDrawerOpened(false);
        setFeatureTypeMode(FeatureTypeMode.VIEW);
    }, [selectedObjects, setSelectedObjects, setColumnsToModify, setClickedMapFeature, setWorkingLayerDrawerOpened, setFeatureTypeMode]);

    const { handleSave, handleDelete, trySilentSave } = useFeatureTypeActions({
        clickedMapFeature,
        currentMapWorkingSource,
        clickableLayer,
        formData,
        columns: columnsToValidate,
        validateAll: validateAllWithLinks,
        onSuccess: handleSuccess,
    });

    const handleModeChange = useCallback(
        (newMode: FeatureTypeMode) => {
            if (newMode !== FeatureTypeMode.VIEW || !hasPendingForm) {
                setFeatureTypeMode(newMode);
                return;
            }

            guard(() => setFeatureTypeMode(newMode), undefined, "finish_before_view");
        },
        [guard, hasPendingForm, setFeatureTypeMode]
    );

    const handleLayerVisibility = useCallback(() => {
        if (clickableLayer && !clickableLayer.getVisible()) {
            handleCancel();
        }
    }, [clickableLayer, handleCancel]);

    useEffect(() => {
        mapSwitcher?.on("layerswitcher:change:visibility" as EventTypes, handleLayerVisibility);
        return () => {
            mapSwitcher?.un("layerswitcher:change:visibility" as EventTypes, handleLayerVisibility);
        };
    }, [mapSwitcher, clickableLayer, handleCancel, handleLayerVisibility]);

    useEffect(() => {
        if (clickedMapFeature) {
            clickedMapFeature.set(FEATURE_TYPE_SELECTED_PROPERTY, true);
            clickedMapFeature.changed();
        }
        return () => {
            if (clickedMapFeature) {
                clickedMapFeature.unset(FEATURE_TYPE_SELECTED_PROPERTY);
                clickedMapFeature.changed();
            }
        };
    }, [clickedMapFeature, geoserviceData, clickableLayer, setWorkingLayerDrawerOpened]);

    // Before letting the user navigate away from his new object form without saving
    // We ensure that the form is valid (in terms of field constraints)
    useEffect(() => {
        if (!hasPendingForm) return;
        setPendingFeatureFormValidator(trySilentSave);
        return () => setPendingFeatureFormValidator(null);
    }, [hasPendingForm, trySilentSave, setPendingFeatureFormValidator]);

    const guardedClose = useCallback(() => {
        if (!hasPendingForm) {
            (onClose ?? handleCancel)();
            return;
        }
        guard(onClose ?? handleCancel, undefined, "finish_before_close");
    }, [guard, hasPendingForm, onClose, handleCancel]);

    if (!pointData) return null;

    return (
        <div className="feature-type-form-container">
            <FeatureTypeFormHeader
                title={`${isNewFeature ? t("state") + " " : ""}${geoserviceData?.title || ""}`}
                featureId={pointData?.[geoserviceData?.idName || "id"] || ""}
                mode={FeatureTypeMode.EDIT}
                isEditAuthorised={isEditAuthorised}
                onModeChange={handleModeChange}
                onClose={guardedClose}
            />
            <div className="feature-type-form-scrollable">
                <FeatureTypeFormAutomatic
                    columns={columns}
                    onAutomaticFieldsCalculated={handleAutomaticFieldsCalculated}
                    onCalculatingChange={setIsCalculatingAutomatic}
                />
                <FeatureTypeFormFields
                    columns={columns}
                    formData={formData}
                    validationErrors={fieldErrors}
                    missingLinkedIds={missingLinkedIds}
                    updateField={updateField}
                    idName={geoserviceData?.idName || "id"}
                />
            </div>

            <div className="feature-type-form-actions-fixed">
                <FeatureTypeFormActions
                    onSave={() => handleSave()}
                    onDelete={() => handleDelete()}
                    onCancel={guardedClose}
                    isSaveDisabled={isCalculatingAutomatic || isCheckingLinks}
                />
            </div>
        </div>
    );
};

export default memo(EditFeatureTypeForm);
