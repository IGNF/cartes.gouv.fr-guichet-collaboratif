import { useCallback, useRef, useState } from "react";
import { TranslationFunction } from "i18nifty/typeUtils/TranslationFunction";

import {
    IMPORT_DEFAULT_CRS,
    IMPORT_MAX_FEATURES,
    IMPORT_MAX_FILE_SIZE_MB,
    ImportBlockingError,
    ImportFileError,
    ImportResult,
    InspectedImportFile,
} from "@/constants/import";
import useImportFile from "@/hooks/working-layer/useImportFile";
import { useTranslation } from "@/i18n";
import { ComponentKey } from "@/i18n/types";

/** `aboutFile`: false for errors the user cannot fix by choosing another file (contribution areas, working layer) */
export interface ImportStepError {
    message: string;
    aboutFile: boolean;
}

const getBlockingMessage = (t: TranslationFunction<"ImportFileModal", ComponentKey>, code: ImportBlockingError): string => {
    switch (code) {
        case ImportBlockingError.FILE_TOO_LARGE:
            return t("error_file_too_large", { maxSizeMb: IMPORT_MAX_FILE_SIZE_MB });
        case ImportBlockingError.TOO_MANY_FEATURES:
            return t("error_too_many_features", { maxFeatures: IMPORT_MAX_FEATURES });
        default:
            return t(`error_${code}`);
    }
};

/** State of the import modal: file step (file, inspection, CRS), then report step (result) */
export default function useImportFileSteps() {
    const { t } = useTranslation({ ImportFileModal: {} });
    const { layerCrs, crsOptions, inspect, analyze, commit } = useImportFile();

    const [file, setFile] = useState<File | null>(null);
    const [inspected, setInspected] = useState<InspectedImportFile | null>(null);
    const [crs, setCrs] = useState<string>(IMPORT_DEFAULT_CRS);
    const [error, setError] = useState<ImportStepError | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [result, setResult] = useState<ImportResult | null>(null);

    const inspectionId = useRef(0);
    const analysisId = useRef(0);

    const toStepError = useCallback(
        (e: unknown): ImportStepError =>
            e instanceof ImportFileError
                ? { message: getBlockingMessage(t, e.code), aboutFile: e.code !== ImportBlockingError.UNAVAILABLE }
                : { message: t("error_unreadable"), aboutFile: true },
        [t]
    );

    const reset = useCallback(() => {
        inspectionId.current++;
        analysisId.current++;
        setFile(null);
        setInspected(null);
        setCrs(IMPORT_DEFAULT_CRS);
        setError(null);
        setIsLoading(false);
        setResult(null);
    }, []);

    /** A CRS declared by the file replaces the selected one; otherwise the user's choice is kept */
    const changeFile = useCallback(
        (next: File | null) => {
            analysisId.current++;
            const id = ++inspectionId.current;
            setFile(next);
            setInspected(null);
            setError(null);
            setIsLoading(!!next);
            if (!next) return;
            inspect(next)
                .then((inspection) => {
                    if (id !== inspectionId.current) return;
                    setInspected(inspection);
                    if (inspection.declaredCrs?.code) setCrs(inspection.declaredCrs.code);
                })
                .catch((e: unknown) => {
                    if (id === inspectionId.current) setError(toStepError(e));
                })
                .finally(() => {
                    if (id === inspectionId.current) setIsLoading(false);
                });
        },
        [inspect, toStepError]
    );

    const next = useCallback(async () => {
        if (!inspected) return;
        const id = ++analysisId.current;
        setIsLoading(true);
        setError(null);
        try {
            const analyzed = await analyze(inspected, crs);
            if (id === analysisId.current) setResult(analyzed);
        } catch (e) {
            if (id === analysisId.current) setError(toStepError(e));
        } finally {
            if (id === analysisId.current) setIsLoading(false);
        }
    }, [inspected, crs, analyze, toStepError]);

    const back = useCallback(() => setResult(null), []);

    /** Count of objects added to the layer properly */
    const commitImport = useCallback((): number => (result ? commit(result) : 0), [result, commit]);

    return { file, inspected, crs, setCrs, crsOptions, layerCrs, error, isLoading, result, changeFile, next, back, commitImport, reset };
}
