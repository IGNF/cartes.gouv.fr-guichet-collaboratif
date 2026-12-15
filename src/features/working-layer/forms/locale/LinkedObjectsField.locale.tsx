import { Translations } from "@/i18n/types";
import { declareComponentKeys } from "i18nifty";

export const LinkedObjectsFieldFrTranslations: Translations<"fr">["LinkedObjectsField"] = {
    add_label: ({ attribute }) => `Ajouter un identifiant à « ${attribute} »`,
    add_placeholder: "Identifiant",
    add: "Ajouter",
    pick_start: "Choisir sur la carte",
    pick_stop: "Terminer la sélection",
    pick_hint: "Cliquez sur un objet de la carte pour l'ajouter ou le retirer. Échap pour terminer.",
};

export const LinkedObjectsFieldEnTranslations: Translations<"en">["LinkedObjectsField"] = {
    add_label: ({ attribute }) => `Add an identifier to "${attribute}"`,
    add_placeholder: "Identifier",
    add: "Add",
    pick_start: "Pick on the map",
    pick_stop: "Finish selection",
    pick_hint: "Click an object on the map to add or remove it. Escape to finish.",
};

const { i18n } = declareComponentKeys<
    "add_placeholder" | "add" | "pick_start" | "pick_stop" | "pick_hint" | { K: "add_label"; P: { attribute: string }; R: string }
>()("LinkedObjectsField");

export type I18n = typeof i18n;
