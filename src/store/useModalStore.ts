import { createModal } from "@codegouvfr/react-dsfr/Modal";
import { create } from "zustand";

interface ModalState {
    replyReportModal: ReturnType<typeof createModal>;
    deleteReportModal: ReturnType<typeof createModal>;
    deleteShareReportModal: ReturnType<typeof createModal>;
    confirmCancelModal: ReturnType<typeof createModal>;
    confirmResetContributionModal: ReturnType<typeof createModal>;
    confirmSaveContributionModal: ReturnType<typeof createModal>;
    shareReport: ReturnType<typeof createModal>;
    confirmMultipleDeselectionModal: ReturnType<typeof createModal>;
    confirmMultipleObjectsActionModal: ReturnType<typeof createModal>;
    shareReportFilters: ReturnType<typeof createModal>;
    searchModal: ReturnType<typeof createModal>;
    confirmDeleteObjectSearchModal: ReturnType<typeof createModal>;
    confirmDeleteSavedSearchModal: ReturnType<typeof createModal>;
    exportMapModal: ReturnType<typeof createModal>;
    selectionExportModal: ReturnType<typeof createModal>;
    namedPositionModal: ReturnType<typeof createModal>;
    mergeFeatureAttributesModal: ReturnType<typeof createModal>;
    documentModal: ReturnType<typeof createModal>;
    confirmDeleteAttachmentModal: ReturnType<typeof createModal>;
    confirmFarReportModal: ReturnType<typeof createModal>;
    confirmDiscardSketchModal: ReturnType<typeof createModal>;
}

const modalConfigs = [
    { key: "replyReportModal", id: "answerreport-modal" },
    { key: "deleteReportModal", id: "deletereport-modal" },
    { key: "deleteShareReportModal", id: "deletesharereport-modal" },
    { key: "confirmCancelModal", id: "cancelreport-modal" },
    { key: "confirmResetContributionModal", id: "confirm-reset-contribution-modal" },
    { key: "confirmSaveContributionModal", id: "confirm-save-contribution-modal" },
    { key: "shareReport", id: "share-report-modal" },
    { key: "confirmMultipleDeselectionModal", id: "confirm-multiplr-deselection-modal" },
    { key: "confirmMultipleDeselectionModal", id: "confirm-multiple-deselection-modal" },
    { key: "confirmMultipleObjectsActionModal", id: "confirm-multiple-objects-action-modal" },
    { key: "shareReportFilters", id: "share-report-filters-modal" },
    { key: "searchModal", id: "search-modal" },
    { key: "confirmDeleteObjectSearchModal", id: "confirm-delete-object-search-modal" },
    { key: "confirmDeleteSavedSearchModal", id: "confirm-delete-saved-search-modal" },
    { key: "exportMapModal", id: "export-map-modal" },
    { key: "selectionExportModal", id: "selection-export-modal" },
    { key: "namedPositionModal", id: "named-position-modal" },
    { key: "mergeFeatureAttributesModal", id: "merge-feature-attributes-modal" },
    { key: "documentModal", id: "document-modal" },
    { key: "confirmDeleteAttachmentModal", id: "confirm-delete-attachment-modal" },
    { key: "confirmFarReportModal", id: "confirm-far-report-modal" },
    { key: "confirmDiscardSketchModal", id: "confirm-discard-sketch-modal" },
];

const modals = modalConfigs.reduce((acc, { key, id }) => {
    acc[key as keyof ModalState] = createModal({ id, isOpenedByDefault: false });
    return acc;
}, {} as ModalState);

export const useModalStore = create<ModalState>(() => ({
    ...modals,
}));
