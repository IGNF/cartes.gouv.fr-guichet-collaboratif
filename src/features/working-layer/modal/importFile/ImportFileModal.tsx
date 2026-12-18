import { useIsModalOpen } from "@codegouvfr/react-dsfr/Modal/useIsModalOpen";
import Stepper from "@codegouvfr/react-dsfr/Stepper";

import LoaderComponent from "@/components/LoaderComponent";
import ModaleComponent from "@/components/ModaleComponent";
import { StatusMessage } from "@/constants/communities/types";
import useImportFileSteps from "@/hooks/working-layer/useImportFileSteps";
import { useTranslation } from "@/i18n";
import { useCommunityStore, useModalStore } from "@/store";
import ImportFileStepFile from "./ImportFileStepFile";
import ImportFileStepReport from "./ImportFileStepReport";

export default function ImportFileModal() {
    const { importFileModal } = useModalStore();
    const { addAlertMessage } = useCommunityStore();
    const { t } = useTranslation({ ImportFileModal });
    const { file, inspected, crs, setCrs, crsOptions, layerCrs, error, isLoading, result, changeFile, next, back, commitImport, reset } = useImportFileSteps();

    useIsModalOpen(importFileModal, { onConceal: reset });

    const handleImport = () => {
        const count = commitImport();
        if (count > 0) addAlertMessage(StatusMessage.success, t("success_status", { count }), 5000);
    };

    const acceptedCount = result?.accepted.length ?? 0;
    const isDeclaredCrsUnsupported = !!inspected?.declaredCrs && !inspected.declaredCrs.code;

    return (
        <ModaleComponent
            modal={importFileModal}
            title={t("title")}
            size="large"
            onConfirm={result ? handleImport : () => void next()}
            confirmText={result ? t("import_count", { count: acceptedCount }) : t("next")}
            confirmDisabled={result ? acceptedCount === 0 : !inspected || isLoading || isDeclaredCrsUnsupported}
            keepOpenOnConfirm={!result}
            onClose={importFileModal.close}
            cancelText={t("cancel")}
        >
            <Stepper currentStep={result ? 2 : 1} stepCount={2} title={result ? t("step_report") : t("step_file")} />
            <div role="status" aria-live="polite" className="import-file-loading">
                {isLoading ? (
                    <>
                        <LoaderComponent /> {t("analyzing")}
                    </>
                ) : (
                    error && <span className="fr-sr-only">{error.message}</span>
                )}
            </div>
            {result ? (
                <ImportFileStepReport t={t} result={result} onBack={back} />
            ) : (
                <ImportFileStepFile
                    t={t}
                    file={file}
                    inspected={inspected}
                    crs={crs}
                    crsOptions={crsOptions}
                    layerCrs={layerCrs}
                    error={error}
                    isLoading={isLoading}
                    onFileChange={changeFile}
                    onCrsChange={setCrs}
                />
            )}
        </ModaleComponent>
    );
}
