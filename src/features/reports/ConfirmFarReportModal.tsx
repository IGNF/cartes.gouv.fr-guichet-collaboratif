import { useCallback, useEffect } from "react";
import { useIsModalOpen } from "@codegouvfr/react-dsfr/Modal/useIsModalOpen";

import ModaleComponent from "@/components/ModaleComponent";
import useCreateReportAtCoordinate from "@/hooks/reports/useCreateReportAtCoordinate";
import { useTranslation } from "@/i18n";
import { useModalStore, useReportStore } from "@/store";

export default function ConfirmFarReportModal() {
    const { t } = useTranslation({ ConfirmFarReportModal });
    const { confirmFarReportModal } = useModalStore();
    const { pendingReportPosition, setPendingReportPosition } = useReportStore();
    const { createReportAt, sketchObjects } = useCreateReportAtCoordinate();

    const onConfirm = useCallback(() => {
        confirmFarReportModal.close();
        if (pendingReportPosition) createReportAt(pendingReportPosition.coordinate);
    }, [confirmFarReportModal, createReportAt, pendingReportPosition]);

    const onClose = useCallback(() => {
        confirmFarReportModal.close();
    }, [confirmFarReportModal]);

    const isOpen = useIsModalOpen(confirmFarReportModal, {
        onConceal: () => setPendingReportPosition(null),
    });

    // Escape must only cancel the modal: handle it before the DSFR and keep it away from the map key handlers
    // (which would otherwise release the selection the report is being created from)
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            confirmFarReportModal.close();
        };

        document.addEventListener("keydown", handleKeyDown, true);
        return () => document.removeEventListener("keydown", handleKeyDown, true);
    }, [confirmFarReportModal, isOpen]);

    return (
        <ModaleComponent modal={confirmFarReportModal} title={t("title")} onConfirm={onConfirm} onClose={onClose} cancelText={t("no")} confirmText={t("yes")}>
            {pendingReportPosition && <p>{t("message", { distance: Math.round(pendingReportPosition.distance), objectsCount: sketchObjects.length })}</p>}
        </ModaleComponent>
    );
}
