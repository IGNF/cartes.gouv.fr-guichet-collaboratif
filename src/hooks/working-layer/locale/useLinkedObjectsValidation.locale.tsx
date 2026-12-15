import { Translations } from "@/i18n/types";
import { declareComponentKeys } from "i18nifty";

export const useLinkedObjectsValidationFrTranslations: Translations<"fr">["useLinkedObjectsValidation"] = {
    error_linked_not_found: ({ ids, count, layer }) =>
        count > 1 ? `Objets introuvables dans la couche liée « ${layer} » : ${ids}.` : `Objet introuvable dans la couche liée « ${layer} » : ${ids}.`,
};

export const useLinkedObjectsValidationEnTranslations: Translations<"en">["useLinkedObjectsValidation"] = {
    error_linked_not_found: ({ ids, count, layer }) =>
        count > 1 ? `Objects not found in the linked layer "${layer}": ${ids}.` : `Object not found in the linked layer "${layer}": ${ids}.`,
};

const { i18n } = declareComponentKeys<{ K: "error_linked_not_found"; P: { ids: string; count: number; layer: string }; R: string }>()(
    "useLinkedObjectsValidation"
);

export type I18n = typeof i18n;
