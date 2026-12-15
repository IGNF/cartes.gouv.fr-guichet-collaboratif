import { useCallback, useEffect } from "react";
import { useIsModalOpen } from "@codegouvfr/react-dsfr/Modal/useIsModalOpen";
import VectorSource from "ol/source/Vector";
import { useLocalStorageStore, useMapStore, useModalStore, useReportStore, useUserStore } from "@/store";
import { hasReportParams, REPORTS_LAYER_TYPE } from "@/constants/reports/utils";
import { handleShowOnMap, setDrawingSketchMarkers, STATUS_NOT_ALLOWED } from "@/constants/utils";
import { clearClusterStyles } from "@/constants/reports/utils/cluster";
import { CommunityReport, ParamsReport, toolNames } from "@/constants/reports/types";
import DrawerComponent from "@/components/DrawerComponent";
import ShowReport from "./ShowReport";
import CreateReport from "./CreateReport";
import ConfirmFarReportModal from "./ConfirmFarReportModal";
import TableReportDrawer from "./table/TableReportDrawer";
import EditReport from "./EditReport";
import ConfirmDiscardSketchModal from "./forms/ConfirmDiscardSketchModal";
import Button from "@codegouvfr/react-dsfr/Button";
import { useTranslation } from "@/i18n";
import MapListnerHandlers from "../navigation/controls/custom-controls/interactions/MapListenerHandlers";
import { getCommunityReportById } from "@/api/reportsData";
import { useSearchParams, useNavigate } from "react-router";
import useKeyEvent from "@/hooks/useKeyEvent";
import { CommunityRole } from "@/constants/user/types";
import useCloseReportDrawer from "@/hooks/reports/useCloseReportDrawer";

const ReportDrawer = () => {
    const { user, role } = useUserStore();
    const navigate = useNavigate();

    const {
        reports,
        selectedReport,
        setEditReport,
        setSelectedReport,
        drawerOpened,
        setDrawerOpened,
        tableDrawerOpened,
        responseDrawerOpened,
        setResponseDrawerOpened,
        reportTableWidth,
        setTableDrawerOpened,
    } = useReportStore();

    const { localStorageData } = useLocalStorageStore();

    const { map, setClickedControl } = useMapStore();

    const reportClusterLayer = map?.getAllLayers().find((layer) => layer.get("type") === REPORTS_LAYER_TYPE && layer.getSource() instanceof VectorSource);
    const reportClusterSource = reportClusterLayer?.getSource() as VectorSource;

    const { t } = useTranslation({ ReportDrawer });
    const [searchParams] = useSearchParams();

    const { releaseReportTools, handleCloseDrawer, requestCloseDrawer } = useCloseReportDrawer();
    const { confirmDiscardSketchModal } = useModalStore();
    const isDiscardSketchModalOpen = useIsModalOpen(confirmDiscardSketchModal);

    const handleDrawingAdd = useCallback(
        (e: Event) => {
            clearClusterStyles(reportClusterSource);
            const customEvent = e as CustomEvent<ParamsReport>;
            customEvent.detail.feature.set("new", true);
            if (customEvent.detail.geomType === "Point" && !drawerOpened) {
                customEvent.detail.feature.set("main", true);
                setDrawingSketchMarkers(map, true);
                const toolButton = document.querySelector(`button[id*="${toolNames.point}"]`) as HTMLButtonElement | null;
                const creatButton = document.querySelector(`button[id^="GPshowDrawingPicto-"]`) as HTMLButtonElement | null;
                if (creatButton && creatButton.classList.contains("active")) {
                    creatButton.classList.remove("active");
                }

                if (toolButton && toolButton.classList.contains("drawing-tool-active")) {
                    setClickedControl(null);
                }
                setDrawerOpened(true);
            }
        },
        [drawerOpened, map, reportClusterSource, setDrawerOpened, setClickedControl]
    );

    useEffect(() => {
        if (!drawerOpened) {
            document.addEventListener("create-report-event", handleDrawingAdd);
            if (selectedReport) {
                setDrawerOpened(true);
            }
        } else {
            document.removeEventListener("create-report-event", handleDrawingAdd);
        }

        return () => {
            document.removeEventListener("create-report-event", handleDrawingAdd);
        };
    }, [drawerOpened, selectedReport, handleDrawingAdd, setDrawerOpened]);

    useEffect(() => {
        if (drawerOpened) {
            setTableDrawerOpened(false);
            setResponseDrawerOpened(false);
        } else if (responseDrawerOpened) {
            setDrawerOpened(false);
            setTableDrawerOpened(false);
        } else if (tableDrawerOpened) {
            setDrawerOpened(false);
            setResponseDrawerOpened(false);
        }
    }, [drawerOpened, responseDrawerOpened, setDrawerOpened, setResponseDrawerOpened, setTableDrawerOpened, tableDrawerOpened]);

    const isAdmin = user?.administrator || role === CommunityRole.ADMIN;
    const isCreator = Number(user?.id) === Number(selectedReport?.author?.id);
    const canEditReport = isAdmin || isCreator;

    useEffect(() => {
        if (drawerOpened && selectedReport && canEditReport) {
            setEditReport(true);
        } else {
            setEditReport(false);
        }
    }, [drawerOpened, selectedReport, canEditReport, setEditReport]);

    useKeyEvent(
        "keydown",
        useCallback(
            (e: KeyboardEvent) => {
                // Escape on the confirmation modal only dismisses the modal
                if (e.key === "Escape" && (drawerOpened || tableDrawerOpened) && !isDiscardSketchModalOpen) {
                    requestCloseDrawer();
                }
            },
            [drawerOpened, tableDrawerOpened, isDiscardSketchModalOpen, requestCloseDrawer]
        )
    );

    const reportIdParam = searchParams.get("report");

    const clusterLayer = map?.getAllLayers().find((layer) => layer.get("type") === REPORTS_LAYER_TYPE);
    const clusterSource = clusterLayer?.getSource() as VectorSource;

    const showOnMap = useCallback(
        (report: CommunityReport) => {
            handleShowOnMap(report, map, clusterSource, localStorageData, t, reportTableWidth);
        },
        [map, clusterSource, localStorageData, t, reportTableWidth]
    );

    useEffect(() => {
        if (hasReportParams(searchParams)) {
            setTableDrawerOpened(true);
        }
    }, [setTableDrawerOpened, setEditReport]);

    useEffect(() => {
        if (!reportIdParam) return;
        setDrawerOpened(false);
        setEditReport(false);
        const id = Number(reportIdParam);
        const local = reports.find((r) => Number(r.id) === id);
        if (local) {
            setSelectedReport(local);
            setDrawerOpened(true);
            const newParams = new URLSearchParams(searchParams);
            newParams.delete("report");
            const newSearch = newParams.toString();
            navigate(newSearch ? `?${newSearch}` : window.location.pathname, { replace: true });
            return;
        }

        (async () => {
            const report = await getCommunityReportById(id);
            if (report) {
                setSelectedReport(report);
                showOnMap(report);
                setDrawerOpened(true);
                const newParams = new URLSearchParams(searchParams);
                newParams.delete("report");
                const newSearch = newParams.toString();
                navigate(newSearch ? `?${newSearch}` : window.location.pathname, { replace: true });
            }
        })();
    }, [reportIdParam, reports, setSelectedReport, setEditReport, setDrawerOpened, showOnMap, searchParams, navigate]);

    return (
        <>
            <DrawerComponent
                anchor="left"
                isOpen={drawerOpened || tableDrawerOpened}
                create={!selectedReport}
                onClose={requestCloseDrawer}
                isListingReports={tableDrawerOpened}
            >
                <>
                    {drawerOpened ? (
                        <>
                            <div className="drawer-close">
                                <Button
                                    className="fr-icon--lg"
                                    iconId="ri-close-line"
                                    onClick={requestCloseDrawer}
                                    priority="tertiary no outline"
                                    title="Fermer"
                                    size="medium"
                                >
                                    {t("close")}
                                </Button>
                            </div>
                            {!selectedReport ? (
                                <CreateReport handleCloseDrawer={handleCloseDrawer} />
                            ) : !STATUS_NOT_ALLOWED.includes(selectedReport.status) && canEditReport ? (
                                <EditReport handleCloseDrawer={handleCloseDrawer} handleBack={releaseReportTools} />
                            ) : (
                                <ShowReport handleCloseDrawer={handleCloseDrawer} handleBack={releaseReportTools} />
                            )}
                        </>
                    ) : tableDrawerOpened ? (
                        <TableReportDrawer handleCloseDrawer={requestCloseDrawer} />
                    ) : null}
                </>
            </DrawerComponent>
            <MapListnerHandlers handleCloseDrawer={requestCloseDrawer} />
            <ConfirmFarReportModal />
            <ConfirmDiscardSketchModal />
        </>
    );
};

export default ReportDrawer;
