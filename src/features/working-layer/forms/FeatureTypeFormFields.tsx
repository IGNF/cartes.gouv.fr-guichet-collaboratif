import { useCallback, useMemo } from "react";
import Table from "@codegouvfr/react-dsfr/Table";
import Tooltip from "@codegouvfr/react-dsfr/Tooltip";
import Input from "@codegouvfr/react-dsfr/Input";
import Select from "@codegouvfr/react-dsfr/Select";
import Checkbox from "@codegouvfr/react-dsfr/Checkbox";
import { Upload } from "@codegouvfr/react-dsfr/Upload";
import { FeatureTypeColumn } from "@/constants/communities/types";
import { useTranslation } from "@/i18n";
import { useContributionStore } from "@/store";
import { FeatureTypeMode } from "@/constants/contributions/types";
import { getAllowedEnumValues, getDependencyGroup, normalizeColumnEnum } from "@/constants/communities/utils";

interface FeatureTypeFormFieldsProps {
    columns: FeatureTypeColumn[];
    formData: Record<string, string | number | boolean | File[] | null>;
    validationErrors: Record<string, string | null>;
    updateField: (name: string, value: string | number | boolean | File[] | null, col: FeatureTypeColumn) => void;
    idName?: string;
}

export const FeatureTypeFormFields: React.FC<FeatureTypeFormFieldsProps> = ({ columns, formData, validationErrors, updateField, idName }) => {
    const { selectedObjects, featureTypeMode, columnsToModify, setColumnsToModify } = useContributionStore();
    const { t } = useTranslation({ FeatureTypeFormFields });

    const showTitleCellCheckbox = useMemo(() => featureTypeMode === FeatureTypeMode.EDIT && selectedObjects.length > 1, [featureTypeMode, selectedObjects]);

    const handleCheckboxChange = useCallback(
        (column: FeatureTypeColumn, checked: boolean) => {
            // Columns linked by condition_field are selected and unselected together: a value applied to several objects
            // without its parent or its dependents could be incoherent with their own values
            const group = getDependencyGroup(columns, column.name).filter((col) => col.name === column.name || (!col.read_only && !col.automatic));
            const groupNames = new Set(group.map((col) => col.name));
            const others = columnsToModify.filter((col) => !groupNames.has(col.name));
            setColumnsToModify(checked ? [...others, ...group] : others);
        },
        [columns, columnsToModify, setColumnsToModify]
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
                    const enumSelect = (parseValue: (value: string) => string | number) => {
                        // Uses constraints if defined by condition_field
                        const options: (string | number)[] = getAllowedEnumValues(col, formData);
                        if (v !== null && v !== undefined && v !== "" && !options.some((opt) => String(opt) === String(v))) {
                            options.push(v as string | number);
                        }
                        return (
                            <Select
                                label=""
                                state={error ? "error" : "default"}
                                stateRelatedMessage={error || undefined}
                                nativeSelectProps={{
                                    value: String(v ?? ""),
                                    onChange: (e) => updateField(col.name, e.target.value ? parseValue(e.target.value) : null, col),
                                    required: col.required && isColumnSelected,
                                }}
                            >
                                <option value="">{t("select_placeholder")}</option>
                                {options.map((opt, idx) => (
                                    <option key={idx} value={opt}>
                                        {opt}
                                    </option>
                                ))}
                            </Select>
                        );
                    };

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

                    if (isReadOnly) {
                        valueCell = <span>{String(v ?? "")}</span>;
                    } else {
                        switch (col.type.toLowerCase()) {
                            case "string":
                                valueCell =
                                    enumValues.length > 0 ? (
                                        enumSelect((value) => value)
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
                                        enumSelect(Number)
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
        [columns, formData, validationErrors, showTitleCellCheckbox, columnsToModify, updateField, handleCheckboxChange, t, idName]
    );

    return <Table bordered fixed className="feature-type-form-table" data={dataColumns} />;
};
