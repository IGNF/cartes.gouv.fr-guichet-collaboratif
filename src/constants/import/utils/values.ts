/** Null, undefined, or a string with only whitespace */
export const isEmptyImportValue = (value: unknown): boolean => value === null || value === undefined || (typeof value === "string" && value.trim() === "");

/** Decimal number written with a dot or a comma, optional exponent; null when the text is not one */
export const parseDecimal = (value: string | undefined): number | null => {
    const normalized = (value ?? "").trim().replace(",", ".");
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(normalized)) return null;
    return Number(normalized);
};
