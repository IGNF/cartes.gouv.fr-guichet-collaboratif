import { Translations } from "@/i18n/types";
import { declareComponentKeys } from "i18nifty";

export const WorkingLayerControlFrTranslations: Translations<"fr">["WorkingLayerControl"] = {
    working_layer: "Couche de travail :",
    read_only: "Lecture",
    unsaved_contributions: "Des modifications ne sont pas encore enregistrées : pensez à les enregistrer.",
    linked_layer: ({ layer, linkedLayer, attribute }) => `« ${layer} » est liée à « ${linkedLayer} » par l'attribut « ${attribute} ».`,
};

export const WorkingLayerControlEnTranslations: Translations<"en">["WorkingLayerControl"] = {
    working_layer: "Working layer:",
    read_only: "Read only",
    unsaved_contributions: "Some modifications have not been saved yet: remember to save them.",
    linked_layer: ({ layer, linkedLayer, attribute }) => `"${layer}" is linked to "${linkedLayer}" by the attribute "${attribute}".`,
};

const { i18n } = declareComponentKeys<
    "read_only" | "unsaved_contributions" | "working_layer" | { K: "linked_layer"; P: { layer: string; linkedLayer: string; attribute: string }; R: string }
>()("WorkingLayerControl");
export type I18n = typeof i18n;
