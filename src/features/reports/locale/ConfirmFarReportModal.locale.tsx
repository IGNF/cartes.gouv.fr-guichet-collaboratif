import { Translations } from "@/i18n/types";
import { declareComponentKeys } from "i18nifty";

export const ConfirmFarReportModalFrTranslations: Translations<"fr">["ConfirmFarReportModal"] = {
    title: "Signalement éloigné",
    message: ({ distance, objectsCount }: { distance: number; objectsCount: number }) =>
        objectsCount > 1
            ? `Le signalement se trouve à ${distance} m d'un des objets sélectionnés. Voulez-vous tout de même le créer à cet emplacement ?`
            : `Le signalement se trouve à ${distance} m de l'objet sélectionné. Voulez-vous tout de même le créer à cet emplacement ?`,
    yes: "Oui",
    no: "Non",
};

export const ConfirmFarReportModalEnTranslations: Translations<"en">["ConfirmFarReportModal"] = {
    title: "Distant report",
    message: ({ distance, objectsCount }: { distance: number; objectsCount: number }) =>
        objectsCount > 1
            ? `The report is ${distance} m away from one of the selected objects. Do you still want to create it at this position?`
            : `The report is ${distance} m away from the selected object. Do you still want to create it at this position?`,
    yes: "Yes",
    no: "No",
};

const { i18n } = declareComponentKeys<"title" | "yes" | "no" | { K: "message"; P: { distance: number; objectsCount: number }; R: string }>()(
    "ConfirmFarReportModal"
);
export type I18n = typeof i18n;
