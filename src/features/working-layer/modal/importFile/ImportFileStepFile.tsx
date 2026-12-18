import { DragEvent, useEffect, useRef, useState } from "react";
import { TranslationFunction } from "i18nifty/typeUtils/TranslationFunction";
import Alert from "@codegouvfr/react-dsfr/Alert";
import Select from "@codegouvfr/react-dsfr/Select";
import { Upload } from "@codegouvfr/react-dsfr/Upload";

import { IMPORT_ACCEPTED_EXTENSIONS, IMPORT_MAX_FEATURES, IMPORT_MAX_FILE_SIZE_MB, InspectedImportFile } from "@/constants/import";
import { areEquivalentCrs } from "@/constants/import/utils";
import { ImportStepError } from "@/hooks/working-layer/useImportFileSteps";
import { ComponentKey } from "@/i18n/types";

type Translate = TranslationFunction<"ImportFileModal", ComponentKey>;

interface ImportFileStepFileProps {
    t: Translate;
    file: File | null;
    inspected: InspectedImportFile | null;
    crs: string;
    crsOptions: string[];
    layerCrs: string | null;
    error: ImportStepError | null;
    isLoading: boolean;
    onFileChange: (file: File | null) => void;
    onCrsChange: (crs: string) => void;
}

/** Select hint telling whether the coordinates will be converted, or the error when they cannot be */
const getCrsMessage = (t: Translate, inspected: InspectedImportFile | null, crs: string, layerCrs: string | null): { hint?: string; error?: string } => {
    const declared = inspected?.declaredCrs;
    if (declared && !declared.code) return { error: t("crs_unsupported", { crs: declared.name }) };
    if (!layerCrs) return {};
    return { hint: areEquivalentCrs(crs, layerCrs) ? t("crs_no_conversion", { layerCrs }) : t("crs_conversion", { layerCrs }) };
};

export default function ImportFileStepFile(props: ImportFileStepFileProps) {
    const { t, file, inspected, crs, crsOptions, layerCrs, error, isLoading, onFileChange, onCrsChange } = props;
    const crsMessage = getCrsMessage(t, inspected, crs, layerCrs);
    const fileError = error?.aboutFile ? error.message : null;
    const [isDragOver, setIsDragOver] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    // The native input must show the current file, including one that was dropped or restored from step 2
    useEffect(() => {
        const input = inputRef.current;
        if (!input) return;
        const showFile = () => {
            if (input.files?.[0] === (file ?? undefined)) return;
            const transfer = new DataTransfer();
            if (file) transfer.items.add(file);
            input.files = transfer.files;
        };
        showFile();
        // The input is emptied on click so that picking the same file again fires `change`: a cancelled picker shows the file back
        input.addEventListener("cancel", showFile);
        return () => input.removeEventListener("cancel", showFile);
    }, [file]);
    // A detected CRS absent from the list is added so that the select shows the value actually used
    const options = crsOptions.includes(crs) ? crsOptions : [crs, ...crsOptions];

    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragOver(false);
        if (isLoading) return;
        const dropped = e.dataTransfer.files?.[0];
        if (dropped) onFileChange(dropped);
    };

    return (
        <>
            {error && !error.aboutFile && <Alert severity="error" small description={error.message} className="fr-mb-2w" />}
            <div
                className={`import-file-dropzone${isDragOver ? " import-file-dropzone--over" : ""}`}
                onDragOver={(e) => {
                    e.preventDefault();
                    setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={handleDrop}
            >
                <Upload
                    label={t("file_label")}
                    hint={`${t("file_hint", { formats: IMPORT_ACCEPTED_EXTENSIONS.join(", "), maxSizeMb: IMPORT_MAX_FILE_SIZE_MB, maxFeatures: IMPORT_MAX_FEATURES })}`}
                    state={fileError ? "error" : "default"}
                    stateRelatedMessage={fileError}
                    disabled={isLoading}
                    nativeInputProps={{
                        ref: inputRef,
                        accept: IMPORT_ACCEPTED_EXTENSIONS.join(","),
                        onClick: (e) => {
                            e.currentTarget.value = "";
                        },
                        onChange: (e) => onFileChange(e.target.files?.[0] ?? null),
                    }}
                />
            </div>
            <Select
                label={t("crs_label")}
                hint={crsMessage.hint}
                state={crsMessage.error ? "error" : "default"}
                stateRelatedMessage={crsMessage.error}
                className="fr-mt-3w"
                disabled={isLoading}
                nativeSelectProps={{ value: crs, onChange: (e) => onCrsChange(e.target.value) }}
            >
                {options.map((code) => (
                    <option key={code} value={code}>
                        {code}
                    </option>
                ))}
            </Select>
            <p className="fr-hint-text fr-mt-2w">{t("csv_hint")}</p>
        </>
    );
}
