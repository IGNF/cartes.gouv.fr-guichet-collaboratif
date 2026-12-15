import { Translations } from "@/i18n/types";
import { declareComponentKeys } from "i18nifty";

export const LinkedObjectTagsFrTranslations: Translations<"fr">["LinkedObjectTags"] = {
    layer_hint: ({ layer }) => `Objets de la couche « ${layer} »`,
    linked_objects: "Objets liés",
    remove: ({ id }) => `Retirer ${id}`,
    not_found: ({ id }) => `${id} : objet introuvable`,
};

export const LinkedObjectTagsEnTranslations: Translations<"en">["LinkedObjectTags"] = {
    layer_hint: ({ layer }) => `Objects of the layer "${layer}"`,
    linked_objects: "Linked objects",
    remove: ({ id }) => `Remove ${id}`,
    not_found: ({ id }) => `${id}: object not found`,
};

const { i18n } = declareComponentKeys<
    | "linked_objects"
    | { K: "layer_hint"; P: { layer: string }; R: string }
    | { K: "remove"; P: { id: string }; R: string }
    | { K: "not_found"; P: { id: string }; R: string }
>()("LinkedObjectTags");

export type I18n = typeof i18n;
