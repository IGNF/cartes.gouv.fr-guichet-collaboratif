import { Translations } from "@/i18n/types";
import { declareComponentKeys } from "i18nifty";

export const ImportFileModalFrTranslations: Translations<"fr">["ImportFileModal"] = {
    title: "Importer un fichier",
    step_file: "Fichier",
    step_report: "Vérification",
    cancel: "Annuler",
    back: "Retour",
    next: "Suivant",
    import_count: ({ count }) => (count > 1 ? `Importer ${count} objets` : `Importer ${count} objet`),
    success_status: ({ count }) => (count > 1 ? `${count} objets importés` : `${count} objet importé`),
    file_label: "Fichier à importer",
    file_hint: ({ formats, maxSizeMb, maxFeatures }) => `Formats acceptés : ${formats}. Taille maximale : ${maxSizeMb} Mo, ${maxFeatures} objets.`,
    crs_label: "Système de coordonnées du fichier",
    crs_conversion: ({ layerCrs }) => `Les coordonnées seront converties vers le système de la couche (${layerCrs}).`,
    crs_no_conversion: ({ layerCrs }) => `Système de la couche (${layerCrs}) : aucune conversion nécessaire.`,
    crs_unsupported: ({ crs }) =>
        `Le fichier déclare le système ${crs}, qui n'est pas pris en charge : la conversion est impossible. Reprojetez vos données (par exemple avec QGIS) dans l'un des systèmes proposés avant de les importer.`,
    csv_hint:
        "Fichier CSV : la géométrie doit être dans une colonne wkt, geom, the_geom, json ou portant le nom de la géométrie de la couche, ou dans un couple de colonnes x/y, lon/lat ou longitude/latitude",
    analyzing: "Analyse du fichier en cours",
    error_unsupported_format: "Ce format n'est pas pris en charge. Préparez ou convertissez vos données (par exemple avec QGIS) en GeoJSON ou en CSV.",
    error_file_too_large: ({ maxSizeMb }) =>
        `Le fichier dépasse la taille maximale de ${maxSizeMb} Mo. Découpez ou simplifiez vos données (par exemple avec QGIS) avant de l'importer.`,
    error_unreadable: "Le fichier est vide, illisible ou son contenu est invalide.",
    error_no_geometry_column: "Aucune colonne de géométrie n'a été trouvée dans le fichier CSV.",
    error_wkb_unsupported: "Les géométries au format WKB ne sont pas prises en charge. Utilisez le format WKT.",
    error_too_many_features: ({ maxFeatures }) =>
        `Le fichier contient plus de ${maxFeatures} objets. Découpez vos données en plusieurs fichiers (par exemple avec QGIS) avant de les importer.`,
    error_unavailable: "La couche de travail ou vos zones de contribution ne sont pas encore chargées. Réessayez dans quelques instants ou rechargez la page.",
    summary_title: "Résultat de la vérification",
    summary_accepted: ({ count }) => (count > 1 ? `${count} objets acceptés` : `${count} objet accepté`),
    summary_rejected: ({ count }) => (count > 1 ? `${count} objets rejetés` : `${count} objet rejeté`),
    missing_required: ({ columns }) => `Attributs obligatoires absents du fichier : ${columns}. Les objets concernés pourront être rejetés.`,
    matches_caption: "Correspondance des colonnes du fichier avec les attributs de la couche",
    matches_file_column: "Colonne du fichier",
    matches_layer_column: "Attribut de la couche",
    matches_ignored: "Ignorée",
    rejected_caption: "Objets rejetés",
    rejected_index: "Position",
    rejected_reason: "Motif",
    rejected_column: "Colonne",
    rejected_value: "Valeur",
    rejected_capped: ({ shown, total }) => `Les ${shown} premiers objets rejetés sur ${total} sont affichés. Téléchargez la liste complète pour les voir tous.`,
    rejected_download: "Télécharger la liste des rejets (CSV)",
    rejected_file_suffix: "rejets",
    reason_geometry_missing: "Géométrie absente ou invalide",
    reason_geometry_type: "Type de géométrie incompatible avec la couche",
    reason_not_authorised: "Objet hors de vos zones de contribution",
    reason_value_required: "Valeur obligatoire manquante",
    reason_value_type: "Type de valeur incorrect",
    reason_value_enum: "Valeur absente de la liste autorisée",
    reason_value_constraint: "Contrainte non respectée",
};

export const ImportFileModalEnTranslations: Translations<"en">["ImportFileModal"] = {
    title: "Import a file",
    step_file: "File",
    step_report: "Verification",
    cancel: "Cancel",
    back: "Back",
    next: "Next",
    import_count: ({ count }: { count: number }) => (count > 1 ? `Import ${count} objects` : `Import ${count} object`),
    success_status: ({ count }: { count: number }) => (count > 1 ? `${count} objects imported` : `${count} object imported`),
    file_label: "File to import",
    file_hint: ({ formats, maxSizeMb, maxFeatures }: { formats: string; maxSizeMb: number; maxFeatures: number }) =>
        `Accepted formats: ${formats}. Maximum size: ${maxSizeMb} MB, ${maxFeatures} objects.`,
    crs_label: "File coordinate system",
    crs_conversion: ({ layerCrs }: { layerCrs: string }) => `Coordinates will be converted to the layer system (${layerCrs}).`,
    crs_no_conversion: ({ layerCrs }: { layerCrs: string }) => `Layer system (${layerCrs}): no conversion needed.`,
    crs_unsupported: ({ crs }: { crs: string }) =>
        `The file declares the ${crs} system, which is not supported: conversion is not possible. Reproject your data (for example with QGIS) to one of the listed systems before importing it.`,
    csv_hint:
        "CSV file: the geometry must be in a wkt, geom, the_geom or json column or in one named like the layer geometry, or in a pair of columns x/y, lon/lat or longitude/latitude.",
    analyzing: "Analysing the file",
    error_unsupported_format: "This format is not supported. Prepare or convert your data (for example with QGIS) to GeoJSON or CSV.",
    error_file_too_large: ({ maxSizeMb }: { maxSizeMb: number }) =>
        `The file exceeds the maximum size of ${maxSizeMb} MB. Split or simplify your data (for example with QGIS) before importing it.`,
    error_unreadable: "The file is empty, unreadable or its content is invalid.",
    error_no_geometry_column: "No geometry column was found in the CSV file.",
    error_wkb_unsupported: "WKB geometries are not supported. Use the WKT format.",
    error_too_many_features: ({ maxFeatures }: { maxFeatures: number }) =>
        `The file contains more than ${maxFeatures} objects. Split your data into several files (for example with QGIS) before importing it.`,
    error_unavailable: "The working layer or your contribution areas are not loaded yet. Try again in a moment or reload the page.",
    summary_title: "Verification result",
    summary_accepted: ({ count }: { count: number }) => (count > 1 ? `${count} objects accepted` : `${count} object accepted`),
    summary_rejected: ({ count }: { count: number }) => (count > 1 ? `${count} objects rejected` : `${count} object rejected`),
    missing_required: ({ columns }: { columns: string }) => `Required attributes missing from the file: ${columns}. The affected objects may be rejected.`,
    matches_caption: "Matching of file columns with layer attributes",
    matches_file_column: "File column",
    matches_layer_column: "Layer attribute",
    matches_ignored: "Ignored",
    rejected_caption: "Rejected objects",
    rejected_index: "Position",
    rejected_reason: "Reason",
    rejected_column: "Column",
    rejected_value: "Value",
    rejected_capped: ({ shown, total }: { shown: number; total: number }) =>
        `The first ${shown} rejected objects out of ${total} are displayed. Download the full list to see them all.`,
    rejected_download: "Download the rejects list (CSV)",
    rejected_file_suffix: "rejects",
    reason_geometry_missing: "Missing or invalid geometry",
    reason_geometry_type: "Geometry type incompatible with the layer",
    reason_not_authorised: "Object outside your contribution areas",
    reason_value_required: "Required value missing",
    reason_value_type: "Wrong value type",
    reason_value_enum: "Value not in the allowed list",
    reason_value_constraint: "Constraint not met",
};

const { i18n } = declareComponentKeys<
    | "title"
    | "step_file"
    | "step_report"
    | "cancel"
    | "back"
    | "next"
    | { K: "import_count"; P: { count: number }; R: string }
    | { K: "success_status"; P: { count: number }; R: string }
    | "file_label"
    | { K: "file_hint"; P: { formats: string; maxSizeMb: number; maxFeatures: number }; R: string }
    | "crs_label"
    | { K: "crs_conversion"; P: { layerCrs: string }; R: string }
    | { K: "crs_no_conversion"; P: { layerCrs: string }; R: string }
    | { K: "crs_unsupported"; P: { crs: string }; R: string }
    | "csv_hint"
    | "analyzing"
    | "error_unsupported_format"
    | { K: "error_file_too_large"; P: { maxSizeMb: number }; R: string }
    | "error_unreadable"
    | "error_no_geometry_column"
    | "error_wkb_unsupported"
    | { K: "error_too_many_features"; P: { maxFeatures: number }; R: string }
    | "error_unavailable"
    | "summary_title"
    | { K: "summary_accepted"; P: { count: number }; R: string }
    | { K: "summary_rejected"; P: { count: number }; R: string }
    | { K: "missing_required"; P: { columns: string }; R: string }
    | "matches_caption"
    | "matches_file_column"
    | "matches_layer_column"
    | "matches_ignored"
    | "rejected_caption"
    | "rejected_index"
    | "rejected_reason"
    | "rejected_column"
    | "rejected_value"
    | { K: "rejected_capped"; P: { shown: number; total: number }; R: string }
    | "rejected_download"
    | "rejected_file_suffix"
    | "reason_geometry_missing"
    | "reason_geometry_type"
    | "reason_not_authorised"
    | "reason_value_required"
    | "reason_value_type"
    | "reason_value_enum"
    | "reason_value_constraint"
>()("ImportFileModal");
export type I18n = typeof i18n;
