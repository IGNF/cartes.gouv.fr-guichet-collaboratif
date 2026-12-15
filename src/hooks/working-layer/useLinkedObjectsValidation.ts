import { useCallback, useMemo } from "react";
import { useQueries, UseQueryResult } from "@tanstack/react-query";

import { getExistingLinkedObjectIds } from "@/api/featureTypesData";
import { LINKED_OBJECTS_QUERY_KEY } from "@/constants";
import { FeatureTypeColumn } from "@/constants/communities/types";
import { getLinkColumns, parseLinkedIds } from "@/constants/working-layer/utils";
import useDebounce from "@/hooks/useDebounce";
import { ManualLinkedIds } from "@/hooks/working-layer/useFeatureTypeForm";
import { useTranslation } from "@/i18n";

type FormData = Record<string, string | number | boolean | File[] | null>;

const LINKED_OBJECTS_DEBOUNCE = 500;
const LINKED_OBJECTS_STALE_TIME = 60 * 1000;

interface LinkedObjectsCheckState {
    isLoading: boolean;
    existingIds: (string[] | null)[];
}

const NO_LINK_ERRORS: Record<string, string | null> = {};
const NO_MISSING_LINKED_IDS: Record<string, string[]> = {};

const serializeCheckState = (results: UseQueryResult<string[]>[]) =>
    JSON.stringify({
        // A background refetch keeps its data and must not block saving
        isLoading: results.some((result) => result.isFetching && result.data === undefined),
        existingIds: results.map((result) => result.data ?? null),
    } satisfies LinkedObjectsCheckState);

// Only the ids typed by hand are checked: picked or already saved ones exist on the target layer
export const useLinkedObjectsValidation = (columns: FeatureTypeColumn[], formData: FormData, manualLinkedIds: ManualLinkedIds) => {
    const { t } = useTranslation({ useLinkedObjectsValidation });

    const linkColumns = useMemo(() => getLinkColumns(columns).filter((col) => !col.read_only && !col.automatic), [columns]);

    // Serialized: typing in another field must not restart the check
    const linkedIds = useMemo(
        () =>
            JSON.stringify(
                linkColumns.map((col) => {
                    const typedIds = manualLinkedIds[col.name];
                    return typedIds ? parseLinkedIds(formData[col.name]).filter((id) => typedIds.includes(id)) : [];
                })
            ),
        [linkColumns, formData, manualLinkedIds]
    );
    const checkedLinkedIds = useDebounce(linkedIds, LINKED_OBJECTS_DEBOUNCE);
    const isDebouncing = linkedIds !== checkedLinkedIds;

    const links = useMemo(() => {
        const idsByColumn: string[][] = JSON.parse(checkedLinkedIds);
        return linkColumns.map((col, index) => ({ col, ids: idsByColumn[index] ?? [] }));
    }, [linkColumns, checkedLinkedIds]);

    // Serialized: useQueries returns a new array on every render, which would make the form callbacks unstable (update loop)
    const checkState = useQueries({
        queries: links.map(({ col, ids }) => ({
            queryKey: [LINKED_OBJECTS_QUERY_KEY, col.target_table.id, ...ids],
            queryFn: ({ signal }) => getExistingLinkedObjectIds(col.target_table, ids, signal),
            enabled: ids.length > 0,
            staleTime: LINKED_OBJECTS_STALE_TIME,
            refetchOnWindowFocus: false,
            retry: 1,
        })),
        combine: serializeCheckState,
    });

    const { linkErrors, missingLinkedIds } = useMemo(() => {
        // The checked ids may still be those of the previously edited object
        if (isDebouncing) return { linkErrors: NO_LINK_ERRORS, missingLinkedIds: NO_MISSING_LINKED_IDS };

        const errors: Record<string, string | null> = {};
        const missingIdsByColumn: Record<string, string[]> = {};
        const { existingIds }: LinkedObjectsCheckState = JSON.parse(checkState);

        links.forEach(({ col, ids }, index) => {
            // A failed check does not make the value wrong
            const existing = existingIds[index];
            if (!ids.length || !existing) return;

            const missingIds = ids.filter((id) => !existing.includes(id));
            if (missingIds.length) {
                missingIdsByColumn[col.name] = missingIds;
                errors[col.name] = t("error_linked_not_found", { ids: missingIds.join(", "), count: missingIds.length, layer: col.target_table.title });
            }
        });
        return { linkErrors: errors, missingLinkedIds: missingIdsByColumn };
    }, [isDebouncing, links, checkState, t]);

    const isLoading = useMemo(() => (JSON.parse(checkState) as LinkedObjectsCheckState).isLoading, [checkState]);
    const isCheckingLinks = isDebouncing || isLoading;

    const validateLinks = useCallback(
        (columnsToValidate: FeatureTypeColumn[]) => !isCheckingLinks && !columnsToValidate.some((col) => !!linkErrors[col.name]),
        [isCheckingLinks, linkErrors]
    );

    return { linkErrors, missingLinkedIds, isCheckingLinks, validateLinks };
};
