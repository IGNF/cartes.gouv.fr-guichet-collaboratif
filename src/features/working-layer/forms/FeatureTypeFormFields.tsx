import { useCallback, useMemo } from "react";
import { getUid } from "ol";
import Table from "@codegouvfr/react-dsfr/Table";
import Tooltip from "@codegouvfr/react-dsfr/Tooltip";
import Input from "@codegouvfr/react-dsfr/Input";
import Select from "@codegouvfr/react-dsfr/Select";
import Checkbox from "@codegouvfr/react-dsfr/Checkbox";
import { Upload } from "@codegouvfr/react-dsfr/Upload";
import { FeatureTypeColumn } from "@/constants/communities/types";
import { useTranslation } from "@/i18n";
import { useContributionStore, useMapStore } from "@/store";
import { FeatureTypeMode } from "@/constants/contributions/types";
import { normalizeColumnEnum } from "@/constants/communities/utils";
import { parseLinkedIds } from "@/constants/working-layer/utils";
import LinkedObjectTags from "./LinkedObjectTags";
import LinkedObjectsField from "./LinkedObjectsField";

interface FeatureTypeFormFieldsProps {
    columns: FeatureTypeColumn[];
    formData: Record<string, string | number | boolean | File[] | null>;
    validationErrors: Record<string, string | null>;
    missingLinkedIds?: Record<string, string[]>;
    updateField: (name: string, value: string | number | boolean | File[] | null, col: FeatureTypeColumn, typedLinkedIds?: string[]) => void;
    idName?: string;
}

export const FeatureTypeFormFields: React.FC<FeatureTypeFormFieldsProps> = ({ columns, formData, validationErrors, missingLinkedIds, updateField, idName }) => {
    const { selectedObjects, featureTypeMode, columnsToModify, setColumnsToModify } = useContributionStore();
    const { t } = useTranslation({ FeatureTypeFormFields });
    const clickedMapFeature = useMapStore((state) => state.clickedMapFeature);

    const showTitleCellCheckbox = useMemo(() => featureTypeMode === FeatureTypeMode.EDIT && selectedObjects.length > 1, [featureTypeMode, selectedObjects]);

    const handleCheckboxChange = useCallback(
        (column: FeatureTypeColumn, checked: boolean) => {
            if (checked) {
                if (!columnsToModify.some((col) => col.name === column.name)) {
                    setColumnsToModify([...columnsToModify, column]);
                }
            } else {
                setColumnsToModify(columnsToModify.filter((col) => col.name !== column.name));
            }
        },
        [columnsToModify, setColumnsToModify]
    );

    const dataColumns = useMemo(
        () =>
            columns
                .filter((col) => !col.crs)
                .map((col) => {
                    const v = formData[col.name];
                    const isColumnSelected = !showTitleCellCheckbox || columnsToModify.some((column) => column.name === col.name);
                    const error = isColumnSelected ? validationErrors[col.name] : null;
                    const enumValues = normalizeColumnEnum(col.enum);

                    const isIdColumn = idName && col.name === idName;
                    const isReadOnly = col.read_only || col.automatic || isIdColumn;

                    const titleName = (
                        <span>
                            {showTitleCellCheckbox && !isReadOnly ? (
                                <Checkbox
                                    options={[
                                        {
                                            label: col.title,
                                            nativeInputProps: {
                                                name: `${col.name}`,
                                                checked: isColumnSelected,
                                                onChange: (e) => handleCheckboxChange(col, e.target.checked),
                                            },
                                        },
                                    ]}
                                    orientation="horizontal"
                                />
                            ) : (
                                col.title
                            )}
                            {col.required && !isIdColumn && <span style={{ color: "red" }}> *</span>}
                        </span>
                    );

                    const titleCell = col.description ? (
                        <Tooltip kind="hover" title={<span>{col.description}</span>}>
                            {titleName}
                        </Tooltip>
                    ) : (
                        titleName
                    );
                    let valueCell: React.ReactNode;

                    const targetTable = col.target_table;

                    if (targetTable && isReadOnly && col.type.toLowerCase() === "string") {
                        valueCell = <LinkedObjectTags ids={parseLinkedIds(v)} layerTitle={targetTable.title} />;
                    } else if (isReadOnly) {
                        valueCell = <span>{String(v ?? "")}</span>;
                    } else if (targetTable && col.type.toLowerCase() === "string") {
                        valueCell = (
                            <LinkedObjectsField
                                key={clickedMapFeature ? getUid(clickedMapFeature) : undefined}
                                column={{ ...col, target_table: targetTable }}
                                value={v}
                                error={error}
                                invalidIds={isColumnSelected ? missingLinkedIds?.[col.name] : undefined}
                                required={col.required && isColumnSelected}
                                onChange={(value, typedIds) => updateField(col.name, value, col, typedIds)}
                            />
                        );
                    } else {
                        switch (col.type.toLowerCase()) {
                            case "string":
                                valueCell =
                                    enumValues.length > 0 ? (
                                        <Select
                                            label=""
                                            state={error ? "error" : "default"}
                                            stateRelatedMessage={error || undefined}
                                            nativeSelectProps={{
                                                value: String(v ?? ""),
                                                onChange: (e) => updateField(col.name, e.target.value || null, col),
                                                required: col.required && isColumnSelected,
                                            }}
                                        >
                                            <option value="">{t("select_placeholder")}</option>
                                            {enumValues
                                                .filter((opt) => opt !== null)
                                                .map((opt, idx) => (
                                                    <option key={idx} value={opt ?? ""}>
                                                        {opt}
                                                    </option>
                                                ))}
                                        </Select>
                                    ) : (
                                        <Input
                                            label=""
                                            state={error ? "error" : "default"}
                                            stateRelatedMessage={error || undefined}
                                            nativeInputProps={{
                                                value: (v as string) ?? "",
                                                onChange: (e) => updateField(col.name, e.target.value, col),
                                                required: col.required && isColumnSelected,
                                                minLength: col.min_length ?? undefined,
                                                maxLength: col.max_length ?? undefined,
                                                pattern: col.pattern ?? undefined,
                                            }}
                                        />
                                    );
                                break;

                            case "integer":
                                valueCell =
                                    enumValues.length > 0 ? (
                                        <Select
                                            label=""
                                            state={error ? "error" : "default"}
                                            stateRelatedMessage={error || undefined}
                                            nativeSelectProps={{
                                                value: String(v ?? ""),
                                                onChange: (e) => updateField(col.name, e.target.value ? Number(e.target.value) : null, col),
                                                required: col.required && isColumnSelected,
                                            }}
                                        >
                                            <option value="">{t("select_placeholder")}</option>
                                            {enumValues
                                                .filter((opt) => opt !== null)
                                                .map((opt, idx) => (
                                                    <option key={idx} value={opt ?? ""}>
                                                        {opt}
                                                    </option>
                                                ))}
                                        </Select>
                                    ) : (
                                        <Input
                                            label=""
                                            state={error ? "error" : "default"}
                                            stateRelatedMessage={error || undefined}
                                            nativeInputProps={{
                                                type: "number",
                                                value: (v as number | string) ?? "",
                                                onChange: (e) => updateField(col.name, Number(e.target.value), col),
                                                required: col.required && isColumnSelected,
                                                min: col.min_value ?? undefined,
                                                max: col.max_value ?? undefined,
                                            }}
                                        />
                                    );
                                break;

                            case "boolean":
                                valueCell = (
                                    <Select
                                        label=""
                                        state={error ? "error" : "default"}
                                        stateRelatedMessage={error || undefined}
                                        nativeSelectProps={{
                                            value: v === null || v === undefined ? "" : String(v),
                                            onChange: (e) => {
                                                const val = e.target.value;
                                                updateField(col.name, val === "" ? null : val === "true", col);
                                            },
                                            required: col.required && isColumnSelected,
                                        }}
                                    >
                                        <option value="">{t("select_placeholder")}</option>
                                        <option value="true">{t("yes") || "Oui"}</option>
                                        <option value="false">{t("no") || "Non"}</option>
                                    </Select>
                                );
                                break;

                            case "date":
                                valueCell = (
                                    <Input
                                        label=""
                                        state={error ? "error" : "default"}
                                        stateRelatedMessage={error || undefined}
                                        nativeInputProps={{
                                            type: "date",
                                            value: (v as string) ?? "",
                                            onChange: (e) => updateField(col.name, e.target.value, col),
                                            required: col.required && isColumnSelected,
                                        }}
                                    />
                                );
                                break;

                            case "document":
                                valueCell = (
                                    <Upload
                                        label=""
                                        multiple
                                        className="upload-file"
                                        state={error ? "error" : "default"}
                                        stateRelatedMessage={error || undefined}
                                        nativeInputProps={{
                                            onChange: (e) => updateField(col.name, Array.from(e.target.files ?? []), col),
                                            required: col.required && isColumnSelected,
                                        }}
                                    />
                                );
                                break;

                            default:
                                valueCell = <></>;
                        }
                    }

                    return [
                        titleCell,
                        <div className="feature-type-form-input-cell" key={col.name}>
                            {valueCell}
                        </div>,
                    ];
                }),
        [
            columns,
            formData,
            validationErrors,
            missingLinkedIds,
            showTitleCellCheckbox,
            columnsToModify,
            updateField,
            handleCheckboxChange,
            t,
            idName,
            clickedMapFeature,
        ]
    );

    return <Table bordered fixed className="feature-type-form-table" data={dataColumns} />;
};
