import { ComponentKey } from "@/i18n/types";
import { TranslationFunction } from "i18nifty/typeUtils/TranslationFunction";
import { ArrayGeoJSONProps, CommunityGeoservice, FeatureTypeColumn, GeoJSONProps, LonLatNumber, ObjectProps } from "../types";
import { FEATURE_TYPE_DATA_PROPERTY, FEATURE_TYPE_GEOSERVICE_PROPERTY } from "@/constants";
import { parseWKTGeometry } from "@/constants/wkt";
import { Map } from "ol";
import VectorSource from "ol/source/Vector";
import { Pixel } from "ol/pixel";

export const translateLayerSwitcherControl = (t: TranslationFunction<"useGetMapControls", ComponentKey>) => {
    const switcherControl = document.querySelector('div[id^="GPlayerSwitcher-"]');
    const controlButton = switcherControl?.querySelector('button[id^="GPshowLayersListPicto-"]');
    const controlPanelTitle = switcherControl?.querySelector('div[id^="GPlayersHeaderTitle-"]');
    const controlPanelIcon = switcherControl?.querySelector("label.GPpanelIcon");
    const controlPanelClose = switcherControl?.querySelector('button[id^="GPlayersPanelClose-"]');
    const constrolIconsRemove = switcherControl?.querySelectorAll('button[id^="GPremove_ID_"]');
    const constrolIconsEdit = switcherControl?.querySelectorAll('button[id^="GPedit_ID_"]');
    const constrolIconsInfo = switcherControl?.querySelectorAll('button[id^="GPinfo_ID_"]');
    const constrolIconsAdvancedTools = switcherControl?.querySelectorAll('button[id^="GPshowAdvancedTools_ID_"]');
    const constrolIconsDragAndDrop = switcherControl?.querySelectorAll('div[id^="GPdragndropPicto_ID_"]');
    const constrolIconsVisibility = switcherControl?.querySelectorAll('button[id^="GPvisibilityPicto_ID_"]');
    const constrolIconsExtent = switcherControl?.querySelectorAll('button[id^="GPextent_ID_"]');
    const constrolIconsOpacity = switcherControl?.querySelectorAll('div[id^="GPopacity_ID_"]');

    if (controlButton) {
        controlButton.setAttribute("aria-label", t("control_layer_swticher_aria_label"));
        controlButton.classList.add("gpf-btn--primary", "fr-btn--primary");
        controlButton.classList.remove("gpf-btn--tertiary", "fr-btn--tertiary");
    }
    if (controlPanelTitle) controlPanelTitle.innerHTML = t("control_layer_swticher_pannel_title");
    if (controlPanelIcon) controlPanelIcon.setAttribute("title", t("control_layer_swticher_pannel_title"));
    if (controlPanelClose) {
        controlPanelClose.setAttribute("title", t("close_panel_title"));
        if (controlPanelClose.firstElementChild) controlPanelClose.firstElementChild.innerHTML = t("close_panel_text");
    }

    if (constrolIconsRemove) {
        for (let index = 0; index < constrolIconsRemove?.length; index++) {
            constrolIconsRemove[index].setAttribute("title", t("control_layer_swticher_pannel_icon_title_remove"));
            constrolIconsEdit![index]?.setAttribute("title", t("control_layer_swticher_pannel_icon_title_edit"));
            constrolIconsInfo![index]?.setAttribute("title", t("control_layer_swticher_pannel_icon_title_info"));
            constrolIconsAdvancedTools![index]?.setAttribute("title", t("control_layer_swticher_pannel_icon_title_advanced_tools"));
            constrolIconsDragAndDrop![index]?.setAttribute("title", t("control_layer_swticher_pannel_icon_title_drag_drop"));
            constrolIconsVisibility![index]?.setAttribute("title", t("control_layer_swticher_pannel_icon_title_visibility"));
            constrolIconsExtent![index]?.setAttribute("title", t("control_layer_swticher_pannel_icon_title_extent"));
            constrolIconsOpacity![index]?.setAttribute("title", t("control_layer_swticher_pannel_icon_title_opacity"));
        }
    }
};

export const translateZoomControl = (t: TranslationFunction<"ToolsControl", ComponentKey>) => {
    const zoomInBtn = document.querySelector('button[id="GPzoomIn"]');
    const zoomOutBtn = document.querySelector('button[id="GPzoomOut"]');

    if (zoomInBtn) {
        zoomInBtn.setAttribute("aria-label", t("control_zoom_in") || "Zoom In");
    }

    if (zoomOutBtn) {
        zoomOutBtn.setAttribute("aria-label", t("control_zoom_out") || "Zoom Out");
    }
};

export const translateSearchEngineControl = (t: TranslationFunction<"useGetMapControls", ComponentKey>) => {
    const searchEngineBtn = document.querySelector('button[id^="GPshowSearchEnginePicto-"]');

    if (searchEngineBtn) {
        searchEngineBtn.setAttribute("aria-label", t("control_search_engine_btn") || "Search");
    }
};

export const getWebGLValidProperties = (featureTypeData: ObjectProps) => {
    const validProperties: ObjectProps = {};
    Object.keys(featureTypeData).forEach((key: string) => {
        let value = featureTypeData[key];
        if (typeof value === "boolean") {
            value = value ? 1 : 0;
        }
        if (value === null) return;
        if (isDateFormat(value as string)) value = new Date(value as string).getTime();
        validProperties[key] = value;
    });
    return validProperties;
};

export const getLonLatFromGeometry = (geometryValue: string): { type: string; lonLat: LonLatNumber } | null => {
    const geometry = parseWKTGeometry(geometryValue);
    if (!geometry || geometry.coordinates.length === 0) {
        return null;
    }

    return { type: geometry.type, lonLat: geometry.coordinates };
};

export const arrayToGeoJSON = (arr: ArrayGeoJSONProps[], geoservice: CommunityGeoservice) => {
    const features: GeoJSONProps = {
        type: "FeatureCollection",
        features: [],
    };

    const geometryFieldName = geoservice.geometryName || "geometrie";

    arr.forEach((el, index) => {
        const geometryValue = String(el[geometryFieldName]);

        if (!geometryValue) {
            console.warn(`[arrayToGeoJSON] Feature ${index} missing geometry field "${geometryFieldName}". Available fields:`, Object.keys(el));
            return;
        }

        const geometry = getLonLatFromGeometry(geometryValue);
        if (!geometry) return;
        const { type, lonLat } = geometry;

        const featureTypeData: ObjectProps = { ...el, id: el[`${geoservice.idName}`] };

        delete featureTypeData[geometryFieldName];

        const validProperties: ObjectProps = getWebGLValidProperties(featureTypeData);

        const properties: { [key: string]: string | number | object | null | undefined } = {
            featureType: geoservice.featureType,
            ...validProperties,
        };

        properties[FEATURE_TYPE_DATA_PROPERTY] = featureTypeData;
        properties[FEATURE_TYPE_GEOSERVICE_PROPERTY] = geoservice.featureType ? geoservice : undefined;

        const feature = {
            type: "Feature",
            id: el[`${geoservice.idName}`],
            geometry: {
                type: type,
                coordinates: lonLat,
            },
            geometry_name: geometryFieldName,
            properties,
        };

        features.features.push(feature);
    });
    return features;
};

export const getGeoJSONProps = (arr: GeoJSONProps, geoservice: CommunityGeoservice) => {
    return {
        type: arr.type,
        crs: {
            type: "name",
            properties: {
                name: geoservice.columns?.find((c) => c.name === geoservice.geometryName)?.crs ?? "EPSG:3857",
            },
        },
        features: arr.features.map((el) => {
            const featureTypeData: ObjectProps = {
                ...(typeof el.properties === "object" && el.properties !== null ? el.properties : {}),
                id: el[`${geoservice.idName}`],
            };

            const validProperties: ObjectProps = getWebGLValidProperties(featureTypeData);

            const properties: { [key: string]: string | number | object | null | undefined } = {
                featureType: geoservice.featureType,
                ...validProperties,
            };

            properties[FEATURE_TYPE_DATA_PROPERTY] = featureTypeData;
            properties[FEATURE_TYPE_GEOSERVICE_PROPERTY] = geoservice.featureType ? geoservice : undefined;
            return {
                ...el,
                properties,
            };
        }),
    };
};

export const jsonToHtmlList = (data: object): string => {
    if (Array.isArray(data)) {
        return `<ul class="feature-type-form-table_ul">${data.map((item) => `<li>${jsonToHtmlList(item)}</li>`).join("")}</ul>`;
    } else if (typeof data === "object" && data !== null) {
        return `<ul class="feature-type-form-table_ul">${Object.entries(data)
            .map(([key, value]) => `<li><strong>${key}:</strong> ${jsonToHtmlList(value)}</li>`)
            .join("")}</ul>`;
    } else {
        return String(data);
    }
};

const isEnumValue = (value: unknown): value is string | number | null => value === null || typeof value === "string" || typeof value === "number";

export const normalizeColumnEnum = (enumValues: unknown): (string | number | null)[] => {
    if (Array.isArray(enumValues)) {
        return enumValues.filter(isEnumValue);
    }

    if (typeof enumValues === "string") {
        const trimmedValue = enumValues.trim();
        return trimmedValue ? [trimmedValue] : [];
    }

    if (enumValues === null || enumValues === undefined) {
        return [];
    }

    if (typeof enumValues === "number") {
        return [enumValues];
    }

    if (enumValues && typeof enumValues === "object") {
        return Object.values(enumValues as Record<string, unknown>).filter(isEnumValue);
    }

    return [];
};

const isEmptyFieldValue = (value: unknown) => value === null || value === undefined || value === "";

export const getColumnValueMapping = (col: FeatureTypeColumn): Record<string, unknown> | null => {
    if (!col.condition_field || !col.constraint || col.constraint.type !== "mapping") return null;
    const mapping = col.constraint.mapping;
    return mapping && typeof mapping === "object" && !Array.isArray(mapping) ? (mapping as Record<string, unknown>) : null;
};

/**
 * Returns the enum values of a column that can be selected according to the value of its parent column.
 * - no mapping constraint or empty parent value: the whole enum
 * - parent value not in the mapping, or mapped to an empty list: no value
 */
export const getAllowedEnumValues = (col: FeatureTypeColumn, values: Record<string, unknown>): (string | number)[] => {
    const enumValues = normalizeColumnEnum(col.enum).filter((value): value is string | number => value !== null);
    const mapping = getColumnValueMapping(col);
    if (!mapping || !col.condition_field) return enumValues;

    const parentValue = values[col.condition_field];
    if (isEmptyFieldValue(parentValue)) return enumValues;

    const parentKey = String(parentValue);
    const mappedValues = Object.prototype.hasOwnProperty.call(mapping, parentKey) ? normalizeColumnEnum(mapping[parentKey]) : [];
    const allowed = new Set(mappedValues.filter((value) => value !== null).map(String));

    return enumValues.filter((value) => allowed.has(String(value)));
};

export const isEnumValueAllowed = (col: FeatureTypeColumn, value: unknown, values: Record<string, unknown>): boolean => {
    if (isEmptyFieldValue(value)) return true;
    const mapping = getColumnValueMapping(col);
    if (!mapping || !col.condition_field) return true;

    const parentValue = values[col.condition_field];
    if (isEmptyFieldValue(parentValue)) return true;

    const parentKey = String(parentValue);
    const mappedValues = Object.prototype.hasOwnProperty.call(mapping, parentKey) ? mapping[parentKey] : null;
    return Array.isArray(mappedValues) && mappedValues.some((allowedValue) => String(allowedValue) === String(value));
};

/** Columns depending, directly or not, on the given column, parents before children */
export const getDependentColumns = (columns: FeatureTypeColumn[], parentName: string): FeatureTypeColumn[] => {
    const dependents: FeatureTypeColumn[] = [];
    const visited = new Set<string>([parentName]);
    const queue = [parentName];

    while (queue.length) {
        const current = queue.shift();
        columns.forEach((col) => {
            if (col.condition_field === current && getColumnValueMapping(col) && !visited.has(col.name)) {
                visited.add(col.name);
                dependents.push(col);
                queue.push(col.name);
            }
        });
    }

    return dependents;
};

/** Columns linked by condition_field to the given column: its root ancestor followed by all the columns depending on it */
export const getDependencyGroup = (columns: FeatureTypeColumn[], name: string): FeatureTypeColumn[] => {
    const visited = new Set<string>();
    let root = columns.find((col) => col.name === name);

    while (root && !visited.has(root.name)) {
        visited.add(root.name);
        const parentName = getColumnValueMapping(root) ? root.condition_field : null;
        const parent = parentName ? columns.find((col) => col.name === parentName) : undefined;
        if (!parent) break;
        root = parent;
    }

    return root ? [root, ...getDependentColumns(columns, root.name)] : [];
};

export const getIncoherentDependentResets = (dependents: FeatureTypeColumn[], values: Record<string, unknown>, changedName: string): Record<string, null> => {
    const nextValues = { ...values };
    const changed = new Set<string>([changedName]);
    const resets: Record<string, null> = {};

    dependents.forEach((col) => {
        if (!col.condition_field || !changed.has(col.condition_field)) return;
        if (col.read_only || col.automatic) return;
        if (!isEnumValueAllowed(col, nextValues[col.name], nextValues)) {
            nextValues[col.name] = null;
            resets[col.name] = null;
            changed.add(col.name);
        }
    });

    return resets;
};

export const isDateFormat = (value: string) => {
    const regex = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}:\d{2}.*)?$/;
    return typeof value === "string" && regex.test(value);
};

export const getFeaturesInPixelBySource = (map: Map | null, source: VectorSource, pixel: Pixel, hitTolerance: number = 0) => {
    if (!map) return;
    const coordinate = map?.getCoordinateFromPixel(pixel);
    const resolution = map?.getView().getResolution();
    const buffer = (resolution || 0) * hitTolerance;
    const extent = [coordinate![0] - buffer, coordinate![1] - buffer, coordinate![0] + buffer, coordinate![1] + buffer];

    if (source && "getFeaturesInExtent" in source) {
        const featuresAt = source?.getFeaturesInExtent!(extent);
        return featuresAt;
    }
};
