import { useState, useCallback } from "react";
import { FeatureTypeColumn } from "@/constants/communities/types";
import { validateColumnValue } from "@/constants/working-layer/utils/validateColumnValue";
import { useTranslation } from "@/i18n";

interface ValidationErrors {
    [key: string]: string | null;
}

export const useFeatureTypeValidation = () => {
    const { t } = useTranslation({ useFeatureTypeValidation });
    const [validationErrors, setValidationErrors] = useState<ValidationErrors>({});

    const validateField = useCallback(
        (col: FeatureTypeColumn, value: string | number | boolean | File[] | null): string | null => {
            const error = validateColumnValue(col, value);
            return error ? t(error) : null;
        },
        [t]
    );

    const validateAll = useCallback(
        (columns: FeatureTypeColumn[], formData: Record<string, string | number | boolean | File[] | null>): boolean => {
            const errors: ValidationErrors = {};
            columns.forEach((col) => {
                if (!col.crs) {
                    const error = validateField(col, formData[col.name]);
                    if (error) {
                        errors[col.name] = error;
                    }
                }
            });

            setValidationErrors(errors);
            return Object.keys(errors).length === 0;
        },
        [validateField]
    );

    const clearErrors = useCallback(() => {
        setValidationErrors({});
    }, []);

    return {
        validationErrors,
        setValidationErrors,
        validateField,
        validateAll,
        clearErrors,
    };
};
