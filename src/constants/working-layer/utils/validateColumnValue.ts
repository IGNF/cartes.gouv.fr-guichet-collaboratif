import { FeatureTypeColumn } from "@/constants/communities/types";

type ColumnValidationError = "error_required" | "error_min_length" | "error_max_length" | "error_pattern" | "error_min_value" | "error_max_value";

type ColumnValue = string | number | boolean | File[] | null | undefined;

/** Rules of a layer column (required, length, pattern, bounds) checked on a value, null when it is valid */
export const validateColumnValue = (col: FeatureTypeColumn, value: ColumnValue): ColumnValidationError | null => {
    // Automatic columns are read-only and filled by the application: the user cannot fix them
    if (col.automatic) return null;

    if (col.required && (value === null || value === "" || value === undefined)) {
        return "error_required";
    }

    if (!col.nullable && (value === null || value === "")) {
        return "error_required";
    }

    if (col.type.toLowerCase() === "string" && typeof value === "string") {
        if (col.min_length !== null && col.min_length !== undefined && value.length < col.min_length) {
            return "error_min_length";
        }
        if (col.max_length !== null && col.max_length !== undefined && value.length > col.max_length) {
            return "error_max_length";
        }
        if (col.pattern && value) {
            try {
                const regex = new RegExp(`^${col.pattern}$`);
                if (!regex.test(value)) {
                    return "error_pattern";
                }
            } catch (e) {
                console.error("Invalid regex pattern:", col.pattern, e);
            }
        }
    }

    if (col.type.toLowerCase() === "integer" && typeof value === "number") {
        if (col.min_value !== null && col.min_value !== undefined && value < col.min_value) {
            return "error_min_value";
        }
        if (col.max_value !== null && col.max_value !== undefined && value > col.max_value) {
            return "error_max_value";
        }
    }

    return null;
};
