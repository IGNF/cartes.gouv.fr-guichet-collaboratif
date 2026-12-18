import { useCallback, useMemo, useRef } from "react";
import Feature from "ol/Feature";
import { createEmpty, extend, isEmpty } from "ol/extent";

import { FEATURE_TYPE_DATA_PROPERTY, FEATURE_TYPE_NEW_PROPERTY } from "@/constants";
import { ObjectProps } from "@/constants/communities/types";
import { getWebGLValidProperties } from "@/constants/communities/utils";
import { addFeatureProperties, getFeatureBackendId, setFeatNewCoords } from "@/constants/contributions/utils";
import { ImportBlockingError, ImportFileError, ImportResult, InspectedImportFile } from "@/constants/import";
import { buildImportResult, getImportCrsOptions, inspectImportFile, normalizeCrsName, readImportedObjects } from "@/constants/import/utils";
import { addFeaturesInBatches, getSidePanelFitOptions, getSidePanelWidth } from "@/constants/utils";
import { getAutomaticColumns, getLayerProjection } from "@/constants/working-layer/utils";
import { useFeatureAuthorisation } from "@/hooks/working-layer/useContributionAuthorisation";
import { useRefreshAutomaticFields } from "@/hooks/working-layer/useRefreshAutomaticFields";
import useWorkingLayer from "@/hooks/working-layer/useWorkingLayer";
import { useCommunityStore, useContributionStore, useMapStore } from "@/store";

/** Imported objects whose automatic fields are computed at the same time */
const AUTOMATIC_FIELDS_CHUNK_SIZE = 20;

export default function useImportFile() {
    const map = useMapStore((state) => state.map);
    const mapWorkingLayer = useMapStore((state) => state.mapWorkingLayer);
    const saveCreateContributions = useContributionStore((state) => state.saveCreateContributions);
    const communityGridsStatus = useCommunityStore((state) => state.communityGridsStatus);
    const { geoservice, geometryColumn, source } = useWorkingLayer();
    const { isFeatureAuthorised } = useFeatureAuthorisation();
    const refreshAutomaticFields = useRefreshAutomaticFields();
    const committedResults = useRef(new WeakSet<ImportResult>());

    /** Normalized CRS of the working layer, null when unknown */
    const layerCrs = useMemo(() => normalizeCrsName(getLayerProjection(geoservice)), [geoservice]);
    const crsOptions = useMemo(() => getImportCrsOptions(layerCrs), [layerCrs]);

    /** Blocking checks that do not depend on the CRS, run as soon as a file is chosen */
    const inspect = useCallback(
        async (file: File): Promise<InspectedImportFile> => {
            if (!geoservice) throw new ImportFileError(ImportBlockingError.UNAVAILABLE);
            return inspectImportFile(file, geoservice.geometryName);
        },
        [geoservice]
    );

    const analyze = useCallback(
        async (inspected: InspectedImportFile, crs: string): Promise<ImportResult> => {
            const mapProjection = map?.getView().getProjection().getCode();
            // Without the grids, every object would be rejected as not authorised
            if (!geoservice || !mapProjection || communityGridsStatus !== "ready") throw new ImportFileError(ImportBlockingError.UNAVAILABLE);

            // Yields once so the loader is painted before the synchronous reading
            await new Promise((resolve) => setTimeout(resolve, 0));
            const parsed = readImportedObjects(inspected, crs, mapProjection);
            return buildImportResult(inspected.fileName, parsed, geoservice, isFeatureAuthorised);
        },
        [communityGridsStatus, geoservice, isFeatureAuthorised, map]
    );

    /** Remote lookups (address, parcel, altitude...) limited to one chunk at a time; saving stays blocked until the last one */
    const refreshImportedAutomaticFields = useCallback(
        async (features: Feature[]) => {
            const { beginAutomaticComputation, endAutomaticComputation } = useContributionStore.getState();
            beginAutomaticComputation();
            try {
                for (let i = 0; i < features.length; i += AUTOMATIC_FIELDS_CHUNK_SIZE) {
                    await refreshAutomaticFields(features.slice(i, i + AUTOMATIC_FIELDS_CHUNK_SIZE), { onlyEmpty: true });
                }
            } finally {
                endAutomaticComputation();
            }
        },
        [refreshAutomaticFields]
    );

    /** Adds the accepted objects to the working layer as new contributions; returns how many were added */
    const commit = useCallback(
        (result: ImportResult): number => {
            if (!geoservice || !source || result.accepted.length === 0 || committedResults.current.has(result)) return 0;
            committedResults.current.add(result);

            // Read from the store: the contributions may have changed since the last render
            const { contributions, getCreateContributions } = useContributionStore.getState();
            const createdContributions = getCreateContributions();

            // Lowest ids unused by this layer's contributions, which saveContribution matches by id; drawing uses getCreateContributions().length + 1 instead
            const usedIds = new Set(
                contributions.filter((contr) => contr.layer === mapWorkingLayer).map((contr) => Number(getFeatureBackendId(contr.feature)))
            );
            let nextId = 1;
            const getNextTempId = () => {
                while (usedIds.has(nextId)) nextId++;
                usedIds.add(nextId);
                return nextId;
            };

            const features = result.accepted.map(({ feature, values }) => {
                addFeatureProperties(feature, geoservice, createdContributions);
                const featureTypeData: ObjectProps = { ...feature.get(FEATURE_TYPE_DATA_PROPERTY), ...values };
                if (geoservice.idName) featureTypeData[geoservice.idName] = getNextTempId();

                feature.setProperties({ ...getWebGLValidProperties(featureTypeData), [FEATURE_TYPE_DATA_PROPERTY]: featureTypeData });
                feature.set(FEATURE_TYPE_NEW_PROPERTY, true);
                if (geometryColumn?.is3d) setFeatNewCoords(feature);
                return feature;
            });

            addFeaturesInBatches(source, features);
            saveCreateContributions(features, mapWorkingLayer);

            const extent = createEmpty();
            features.forEach((feature) => {
                const geometry = feature.getGeometry();
                if (geometry) extend(extent, geometry.getExtent());
            });
            if (map && !isEmpty(extent) && extent.every(Number.isFinite)) map.getView().fit(extent, getSidePanelFitOptions(map, getSidePanelWidth()));

            if (getAutomaticColumns(geoservice.columns).length > 0) void refreshImportedAutomaticFields(features);
            return features.length;
        },
        [geoservice, geometryColumn, map, mapWorkingLayer, refreshImportedAutomaticFields, saveCreateContributions, source]
    );

    return { layerCrs, crsOptions, inspect, analyze, commit };
}
