import { useEffect, useRef } from "react";
import { TranslationFunction } from "i18nifty/typeUtils/TranslationFunction";
import Alert from "@codegouvfr/react-dsfr/Alert";
import Badge from "@codegouvfr/react-dsfr/Badge";
import Button from "@codegouvfr/react-dsfr/Button";
import Table from "@codegouvfr/react-dsfr/Table";

import { ImportRejectedRow, ImportResult } from "@/constants/import";
import { downloadBlob, escapeCsvValue } from "@/constants/utils";
import { ComponentKey } from "@/i18n/types";

const MAX_REJECTED_ROWS_SHOWN = 50;
const CSV_SEPARATOR = ";";

interface ImportFileStepReportProps {
    t: TranslationFunction<"ImportFileModal", ComponentKey>;
    result: ImportResult;
    onBack: () => void;
}

const downloadRejectedCsv = (t: ImportFileStepReportProps["t"], rejected: ImportRejectedRow[], fileName: string) => {
    const header = [t("rejected_index"), t("rejected_reason"), t("rejected_column"), t("rejected_value")];
    const toLine = (cells: unknown[]) => cells.map((cell) => escapeCsvValue(cell, CSV_SEPARATOR)).join(CSV_SEPARATOR);
    const content = [toLine(header), ...rejected.map((row) => toLine([row.index, t(`reason_${row.reason}`), row.column, row.value]))].join("\r\n");
    downloadBlob(new Blob([`\uFEFF${content}`], { type: "text/csv;charset=utf-8;" }), `${fileName.replace(/\.[^.]+$/, "")}-${t("rejected_file_suffix")}.csv`);
};

export default function ImportFileStepReport(props: ImportFileStepReportProps) {
    const { t, result, onBack } = props;
    const accepted = result.accepted.length;
    const shownRejected = result.rejected.slice(0, MAX_REJECTED_ROWS_SHOWN);
    const headingRef = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        headingRef.current?.focus();
    }, []);

    return (
        <>
            <Button priority="tertiary no outline" size="small" iconId="fr-icon-arrow-left-line" className="fr-mb-2w" onClick={onBack}>
                {t("back")}
            </Button>
            <h2 ref={headingRef} tabIndex={-1} className="fr-h6">
                {t("summary_title")}
            </h2>
            <ul className="fr-badges-group fr-mb-2w">
                <li>
                    <Badge noIcon severity="success">
                        {t("summary_accepted", { count: accepted })}
                    </Badge>
                </li>
                <li>
                    <Badge noIcon severity={result.rejected.length > 0 ? "error" : "new"}>
                        {t("summary_rejected", { count: result.rejected.length })}
                    </Badge>
                </li>
            </ul>

            {result.missingRequired.length > 0 && (
                <Alert severity="warning" small className="fr-mb-2w" description={t("missing_required", { columns: result.missingRequired.join(", ") })} />
            )}

            <div className="import-file-table-scroll fr-mb-2w" tabIndex={0} role="region" aria-label={t("matches_caption")}>
                <Table
                    noScroll
                    caption={t("matches_caption")}
                    headers={[t("matches_file_column"), t("matches_layer_column")]}
                    data={result.matches.map((match) => [
                        match.fileColumn,
                        match.layerColumn ?? (
                            <Badge noIcon severity="warning" small>
                                {t("matches_ignored")}
                            </Badge>
                        ),
                    ])}
                />
            </div>

            {result.rejected.length > 0 && (
                <>
                    <div className="import-file-table-scroll fr-mb-1w" tabIndex={0} role="region" aria-label={t("rejected_caption")}>
                        <Table
                            noScroll
                            caption={t("rejected_caption")}
                            headers={[t("rejected_index"), t("rejected_reason"), t("rejected_column"), t("rejected_value")]}
                            data={shownRejected.map((row) => [row.index, t(`reason_${row.reason}`), row.column ?? "", row.value ?? ""])}
                        />
                    </div>
                    {result.rejected.length > shownRejected.length && (
                        <p className="fr-hint-text fr-mb-2w">{t("rejected_capped", { shown: shownRejected.length, total: result.rejected.length })}</p>
                    )}
                    <Button
                        priority="secondary"
                        size="small"
                        iconId="fr-icon-download-line"
                        onClick={() => downloadRejectedCsv(t, result.rejected, result.fileName)}
                    >
                        {t("rejected_download")}
                    </Button>
                </>
            )}
        </>
    );
}
