import { KeyboardEvent, useEffect, useId, useMemo, useState } from "react";
import Button from "@codegouvfr/react-dsfr/Button";
import Input from "@codegouvfr/react-dsfr/Input";
import { Feature } from "ol";

import { getEditingOverlayStyle, isDefaultLayerStyle } from "@/constants/styles";
import { formatLinkedIds, LinkColumn, parseLinkedIds } from "@/constants/working-layer/utils";
import useHighlightOverlay from "@/hooks/working-layer/useHighlightOverlay";
import useLinkedTargetLayer from "@/hooks/working-layer/useLinkedTargetLayer";
import useStableCallback from "@/hooks/useStableCallback";
import { useTranslation } from "@/i18n";
import { useCommunityStore, useMapStore } from "@/store";
import LinkedObjectTags from "./LinkedObjectTags";

interface LinkedObjectsFieldProps {
    column: LinkColumn;
    value: unknown;
    error?: string | null;
    invalidIds?: string[];
    required?: boolean;
    onChange: (value: string, typedIds?: string[]) => void;
}

// The value stays one "/"-joined string, so validation, multi-object edit and save are unchanged
export default function LinkedObjectsField(props: LinkedObjectsFieldProps) {
    const { column, value, error, invalidIds, required, onChange } = props;
    const { target_table: targetTable } = column;

    const { t } = useTranslation({ LinkedObjectsField });
    const hintId = useId();
    const pickHintId = useId();

    const linkedObjectPick = useMapStore((state) => state.linkedObjectPick);
    const setLinkedObjectPick = useMapStore((state) => state.setLinkedObjectPick);
    const { source: targetSource } = useLinkedTargetLayer(targetTable.id);
    const featureTypeSelectedStyle = useMapStore((state) => state.featureTypeSelectedStyle);
    const targetGeoservice = useCommunityStore((state) => state.communityLayers?.find((layer) => layer.table === targetTable.id)?.geoservice);

    const [draft, setDraft] = useState("");
    const ids = useMemo(() => parseLinkedIds(value), [value]);

    const addDraft = () => {
        const newIds = parseLinkedIds(draft);
        if (!newIds.length) return;
        onChange(
            formatLinkedIds([...new Set([...ids, ...newIds])]),
            newIds.filter((id) => !ids.includes(id))
        );
        setDraft("");
    };

    const handleDraftKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        addDraft();
    };

    const removeId = (id: string) => onChange(formatLinkedIds(ids.filter((linkedId) => linkedId !== id)));

    // Stable: it identifies the pick mode of this field in the store
    const togglePickedId = useStableCallback((id: string) =>
        onChange(formatLinkedIds(ids.includes(id) ? ids.filter((linkedId) => linkedId !== id) : [...ids, id]))
    );

    const isPicking = linkedObjectPick?.onPick === togglePickedId;

    const togglePickMode = () => setLinkedObjectPick(isPicking ? null : { columnName: column.name, targetTable, onPick: togglePickedId });

    useEffect(
        () => () => {
            if (useMapStore.getState().linkedObjectPick?.onPick === togglePickedId) setLinkedObjectPick(null);
        },
        [togglePickedId, setLinkedObjectPick]
    );

    const selectedStyle = useMemo(
        () => getEditingOverlayStyle(isDefaultLayerStyle(targetGeoservice, featureTypeSelectedStyle), false),
        [targetGeoservice, featureTypeSelectedStyle]
    );
    const linkedSource = useHighlightOverlay(selectedStyle, !!targetSource && ids.length > 0);

    useEffect(() => {
        if (!targetSource || !ids.length) return;

        const highlightLinkedObjects = () => {
            linkedSource.clear(true);
            linkedSource.addFeatures(
                ids.flatMap((id) => {
                    const geometry = targetSource.getFeatureById(id)?.getGeometry();
                    return geometry ? [new Feature(geometry)] : [];
                })
            );
        };

        highlightLinkedObjects();
        // The target layer loads its objects with the view
        targetSource.on("change", highlightLinkedObjects);
        return () => targetSource.un("change", highlightLinkedObjects);
    }, [ids, targetSource, linkedSource]);

    return (
        <div className="linked-objects-field">
            <LinkedObjectTags ids={ids} layerTitle={targetTable.title} hintId={hintId} invalidIds={invalidIds} onRemove={removeId} />
            <div className="linked-objects-field__add">
                <Input
                    label={t("add_label", { attribute: column.title })}
                    classes={{ label: "fr-sr-only" }}
                    state={error ? "error" : "default"}
                    stateRelatedMessage={error || undefined}
                    nativeInputProps={{
                        value: draft,
                        placeholder: t("add_placeholder"),
                        onChange: (e) => setDraft(e.target.value),
                        onKeyDown: handleDraftKeyDown,
                        required: required && !ids.length,
                        "aria-describedby": hintId,
                    }}
                />
                <Button
                    size="small"
                    priority="secondary"
                    iconId="fr-icon-add-line"
                    title={t("add")}
                    className="linked-objects-field__add-button"
                    disabled={!draft.trim()}
                    onClick={addDraft}
                />
            </div>
            {targetSource && (
                <>
                    <Button
                        size="small"
                        priority={isPicking ? "primary" : "tertiary"}
                        iconId="fr-icon-cursor-line"
                        className="linked-objects-field__pick-button"
                        nativeButtonProps={{ "aria-pressed": isPicking, "aria-describedby": isPicking ? pickHintId : undefined }}
                        onClick={togglePickMode}
                    >
                        {isPicking ? t("pick_stop") : t("pick_start")}
                    </Button>
                    {isPicking && (
                        <p id={pickHintId} className="fr-hint-text linked-objects-field__pick-hint">
                            {t("pick_hint")}
                        </p>
                    )}
                </>
            )}
        </div>
    );
}
