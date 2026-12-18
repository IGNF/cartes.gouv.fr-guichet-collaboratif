import Papa from "papaparse";

interface ParsedCsv {
    /** Trimmed header names, in file order */
    fields: string[];
    rows: Record<string, string>[];
}

/** Header row turned into records keyed by the trimmed header names; the delimiter is detected, blank lines are skipped, short rows padded with "" */
export const parseCsv = (text: string): ParsedCsv => {
    const { data, meta } = Papa.parse<Record<string, string | undefined>>(text, {
        header: true,
        skipEmptyLines: "greedy",
        transformHeader: (header) => header.trim(),
    });
    const fields = meta.fields ?? [];
    return { fields, rows: data.map((row) => Object.fromEntries(fields.map((field) => [field, row[field] ?? ""]))) };
};
