import Feature from "ol/Feature";

import { CommunityGeoservice } from "@/constants/communities/types";
import { ImportAcceptedObject, ImportRejectedRow, ImportRejectReason, ImportResult, ParsedImportFile } from "@/constants/import";
import { getMissingRequiredColumns, matchColumns } from "./matchColumns";
import { validateImportedFeature } from "./validateImportedFeature";

/** Matches the file columns to the layer, validates every object, then checks the valid ones with authorized grids */
export const buildImportResult = (
    fileName: string,
    parsed: ParsedImportFile,
    geoservice: CommunityGeoservice,
    isAuthorised: (feature: Feature) => boolean
): ImportResult => {
    const matches = matchColumns(parsed.columns, geoservice);
    const accepted: ImportAcceptedObject[] = [];
    const rejected: ImportRejectedRow[] = [];

    parsed.objects.forEach((object) => {
        const outcome = validateImportedFeature(object, geoservice, matches);
        if (outcome.reject) rejected.push(outcome.reject);
        else if (!isAuthorised(outcome.accepted.feature)) rejected.push({ index: object.index, reason: ImportRejectReason.NOT_AUTHORISED });
        else accepted.push(outcome.accepted);
    });

    return { fileName, accepted, rejected, matches, missingRequired: getMissingRequiredColumns(geoservice, matches) };
};
