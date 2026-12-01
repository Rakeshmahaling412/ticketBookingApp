import Grid from '../../Grid/Grid';
import { IMonitoringMergedControl } from '../../../services/Transformer/Monitoring/monitoring.service.transformer';
import { MonitoringService as DiscoveryMonitoringService } from '../../../services/Http/Discovery/monitoring.service';
import { DiscoveryTenantEnum } from '../../../services/Http/Discovery';
import { MonitoringService } from '../../../services/Http/Monitoring/monitoring.service';
import { useHistory } from 'react-router-dom';
import {
    CellClickedEvent,
    ClientSideRowModelModule,
    ColumnsToolPanelModule,
    MenuModule,
    ModuleRegistry,
} from '@ag-grid-enterprise/all-modules';
import { BadgeColumnRenderer } from '../../Grid/CellRenderer';
import { useIntl } from 'react-intl';
import { ICellRendererParams } from 'ag-grid-community';
import { useEffect, useMemo, useState } from 'react';
import { useDispatch } from 'react-redux';
import { MonitoringServiceTransformer } from '../../../services/Transformer/Monitoring/monitoring.service.transformer';
import { getMenuItems, MenuType } from '../../../redux/reducers/menu/menuActionParam';

ModuleRegistry.registerModules([ClientSideRowModelModule, MenuModule, ColumnsToolPanelModule]);

interface ISourceRow {
    sourceName: string;
    status: string;
    startDate: string;
    endDate: string;
    controlDate: string;
    message: string;
    monitoringDetail?: number | string;
}

interface IControlRow {
    rowId: string;
    control: string;
    source: string;
    status: string;
    sourceStates: string;
    sourceStatesColor: string;
    canceled: number | null;
    running: number | null;
    validated: number | null;
    notInstantiated: number | null;
    autoclosed: number | null;
    total: number | null;
    message: string;
    frequency?: string;
    expectedLaunchTime?: string;
    actualLaunchTime?: string;
    deltaLaunchTime?: string;
    expectedEndTime?: string;
    actualEndTime?: string;
    deltaEndTime?: string;
    slaCet?: string;
}

interface IMonitoringCasesProps {
    rowData: IMonitoringMergedControl[];
    isLoading: boolean;
    fromDate?: string;
    toDate?: string;
    heightSize: string;
    onOpenSourceMessage?: (message: string) => void;
}

const getStatusBadgeClass = (status?: string): string => {
    const normalizedStatus = (status || '').trim().toUpperCase();

    if (['SUCCESS', 'COMPLETED', 'DONE', 'VALIDATED', 'DONE_WITH_WARNING'].includes(normalizedStatus)) {
        return 'badge-discreet-success';
    }
    if (['PENDING', 'RUNNING', 'IN_PROGRESS', 'PROCESSING'].includes(normalizedStatus)) {
        return 'badge-discreet-warning';
    }
    if (['FAILED', 'ERROR', 'DONE_WITHERROR', 'DONE_WITH_ERROR', 'DONE_WITHWARNING'].includes(normalizedStatus)) {
        return 'badge-discreet-danger';
    }
    return 'badge-discreet-info';
};

const StatusBadge = ({ status }: { status?: string }) => {
    const value = status && status.trim() ? status : '-';
    return <span className={`badge badge-pill ${getStatusBadgeClass(status)}`}>{value}</span>;
};

export default function MonitoringCases({
    heightSize,
    rowData,
    isLoading,
    fromDate,
    toDate,
    onOpenSourceMessage,
}: IMonitoringCasesProps) {
    const history = useHistory();
    const intl = useIntl();
    const dispatch = useDispatch();

    // Source names/count metadata comes from the existing count-by-sources API.
    const [controlDetails, setControlDetails] = useState<{ [controlName: string]: ISourceRow[] }>({});
    // Detailed source statuses come from the existing Discovery sources API.
    const [sourceDetailsLoaded, setSourceDetailsLoaded] = useState<{ [controlName: string]: boolean }>({});
    const [selectedControlName, setSelectedControlName] = useState<string | null>(null);
    const [sourceDetailsLoading, setSourceDetailsLoading] = useState(false);

    const selectedControl = useMemo(
        () => rowData.find((control) => control.controlName === selectedControlName),
        [rowData, selectedControlName],
    );

    const formatTime = (value?: string) => {
        if (!value) {
            return '-';
        }

        const timeMatch = value.match(/(\d{2}:\d{2})/);
        if (timeMatch) {
            return timeMatch[1];
        }

        const parsedDate = new Date(value);
        if (Number.isNaN(parsedDate.getTime())) {
            return value;
        }

        return parsedDate.toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        });
    };

    const formatValue = (value: unknown) => {
        if (value === null || value === undefined || value === '') {
            return '-';
        }
        return String(value);
    };

    const formatDate = (dateString: string) => new Date(dateString).getTime();

    const loadControlSources = (controlName: string) => {
        if (!controlName || !fromDate || !toDate || sourceDetailsLoaded[controlName]) {
            return;
        }

        setSourceDetailsLoading(true);
        DiscoveryMonitoringService.getSourcesDetails(
            DiscoveryTenantEnum.FOX,
            fromDate,
            toDate,
            controlName,
        )
            .then((response) => {
                const existingSources = controlDetails[controlName] || [];
                const responseSources: ISourceRow[] = (response.data || []).map((item) => ({
                    sourceName: item.sourceName || '-',
                    status: item.status || '-',
                    startDate: item.startDate || '',
                    endDate: item.endDate || '',
                    controlDate: item.controlDate || '',
                    message: item.message || '',
                    monitoringDetail:
                        existingSources.find((source) => source.sourceName === item.sourceName)?.monitoringDetail || '-',
                }));

                // Keep API-provided source names if the details endpoint returns no rows.
                const mergedSources = responseSources.length > 0
                    ? responseSources
                    : existingSources;

                setControlDetails((previous) => ({
                    ...previous,
                    [controlName]: mergedSources,
                }));
                setSourceDetailsLoaded((previous) => ({
                    ...previous,
                    [controlName]: true,
                }));
            })
            .catch(() => {
                // Keep the source names from the count API; do not replace them with mock data.
                setSourceDetailsLoaded((previous) => ({
                    ...previous,
                    [controlName]: true,
                }));
            })
            .finally(() => setSourceDetailsLoading(false));
    };

    const handleControlSelection = (controlName: string) => {
        if (!controlName) {
            return;
        }

        setSelectedControlName((current) => current === controlName ? null : controlName);
        loadControlSources(controlName);
    };

    const handleCellLink = (event: CellClickedEvent) => {
        const startDate = fromDate;
        const endDate = toDate;
        const statusName = event.colDef.headerName;

        if (statusName !== undefined) {
            const listStatus = MonitoringServiceTransformer.getListStatusByEnum(statusName);
            if (listStatus.length > 0) {
                dispatch(getMenuItems(MenuType.GET_ACTIVE_MENU, '/ccm'));
                history.push('/ccm/search', {
                    controlName: event.data.control,
                    startDate: startDate ? formatDate(startDate) : undefined,
                    endDate: endDate ? formatDate(endDate) : undefined,
                    listStatus: [...listStatus],
                });
            }
        }
    };

    const gridRowData: IControlRow[] = useMemo(() => rowData.map((control) => ({
        rowId: `control-${control.controlName}`,
        control: control.controlName,
        source: '-',
        status: control.status || '-',
        sourceStates: control.sourceStates,
        sourceStatesColor: control.sourceStatesColor,
        canceled: control.canceled,
        running: control.running,
        validated: control.validated,
        notInstantiated: control.not_instantiated,
        autoclosed: control.autoclosed,
        total: control.total,
        message: '-',
        frequency: control.frequency,
        expectedLaunchTime: control.expectedLaunchTime,
        actualLaunchTime: control.actualLaunchTime,
        deltaLaunchTime: control.deltaLaunchTime,
        expectedEndTime: control.expectedEndTime,
        actualEndTime: control.actualEndTime,
        deltaEndTime: control.deltaEndTime,
        slaCet: control.slaCet,
    })), [rowData]);

    const columnDefs = [
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.controlname' }),
            field: 'control',
            cellRenderer: (params: ICellRendererParams) => {
                const controlName = params.data?.control;
                const isSelected = selectedControlName === controlName;
                return (
                    <button
                        type="button"
                        className="btn btn-link p-0 text-left d-flex align-items-center h-100 w-100"
                        aria-expanded={isSelected}
                        onClick={(event) => {
                            event.stopPropagation();
                            handleControlSelection(controlName);
                        }}
                    >
                        <span className="mr-2" aria-hidden="true">{isSelected ? '⌄' : '›'}</span>
                        <span>{params.value}</span>
                    </button>
                );
            },
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.sourcing.source.name' }),
            field: 'source',
            valueFormatter: (params: any) => formatValue(params.value),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.status' }),
            field: 'status',
            cellRenderer: (params: ICellRendererParams) => formatValue(params.value),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.frequency' }),
            field: 'frequency',
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.canceled' }),
            field: 'canceled',
            cellRenderer: (params: ICellRendererParams) => BadgeColumnRenderer(params, 'warning', true),
            onCellClicked: (event: CellClickedEvent) => handleCellLink(event),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.running' }),
            field: 'running',
            cellRenderer: (params: ICellRendererParams) => BadgeColumnRenderer(params, 'info', true),
            onCellClicked: (event: CellClickedEvent) => handleCellLink(event),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.validated' }),
            field: 'validated',
            cellRenderer: (params: ICellRendererParams) => BadgeColumnRenderer(params, 'success', true),
            onCellClicked: (event: CellClickedEvent) => handleCellLink(event),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.not-instantiated' }),
            field: 'notInstantiated',
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.total' }),
            field: 'total',
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.source-states' }),
            field: 'sourceStates',
            cellRenderer: (params: any) => params.value
                ? <span className={`badge badge-pill ${params.data?.sourceStatesColor || 'badge-discreet-info'}`}>{params.value}</span>
                : '',
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.expected.launch.time' }),
            field: 'expectedLaunchTime',
            valueFormatter: (params: any) => formatTime(params.value),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.actual.launch.time' }),
            field: 'actualLaunchTime',
            valueFormatter: (params: any) => formatTime(params.value),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.delta.launch.time' }),
            field: 'deltaLaunchTime',
            valueFormatter: (params: any) => formatTime(params.value),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.expected.end.time' }),
            field: 'expectedEndTime',
            valueFormatter: (params: any) => formatTime(params.value),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.actual.end.time' }),
            field: 'actualEndTime',
            valueFormatter: (params: any) => formatTime(params.value),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.delta.end.time' }),
            field: 'deltaEndTime',
            valueFormatter: (params: any) => formatTime(params.value),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.sla.cet' }),
            field: 'slaCet',
        },
    ];

    useEffect(() => {
        if (!fromDate || !toDate) {
            setControlDetails({});
            setSourceDetailsLoaded({});
            setSelectedControlName(null);
            return;
        }

        setSelectedControlName(null);
        setSourceDetailsLoaded({});

        const payload = {
            startDate: fromDate.slice(0, 10),
            endDate: toDate.slice(0, 10),
        };

        MonitoringService.getCountCasesBySources(payload).then((response) => {
            const result: { [controlName: string]: ISourceRow[] } = {};
            for (const item of response.data || []) {
                result[item.control] = (item.source || []).map((source) => ({
                    sourceName: source.scopeDetail,
                    monitoringDetail: source.monitoringDetail,
                    status: '-',
                    startDate: '',
                    endDate: '',
                    controlDate: '',
                    message: '',
                }));
            }
            setControlDetails(result);
        }).catch(() => {
            setControlDetails({});
        });
    }, [fromDate, toDate]);

    const selectedSources = selectedControlName ? (controlDetails[selectedControlName] || []) : [];

    return (
        <div>
            <Grid
                gridId="monitoring-cases-summary-grid"
                heightSize={heightSize}
                rowData={gridRowData}
                columnDefs={columnDefs}
                isLoading={isLoading}
                additionalProps={{
                    immutableData: true,
                    suppressScrollOnNewData: true,
                    getRowNodeId: (data: IControlRow) => data.rowId,
                }}
            />

            {selectedControl && (
                <section className="card mt-3 p-3 monitoring-control-details">
                    <div className="d-flex align-items-center justify-content-between mb-3">
                        <h5 className="mb-0 font-weight-bold">
                            {intl.formatMessage({ id: 'dashboard.monitoring.control.details', defaultMessage: 'Control Details' })}
                            {' - '}{selectedControl.controlName}
                        </h5>
                        <button
                            type="button"
                            className="btn btn-outline-secondary btn-sm"
                            onClick={() => setSelectedControlName(null)}
                        >
                            Close
                        </button>
                    </div>

                    <div className="row mb-3">
                        <div className="col-md-3 mb-2">
                            <strong>Control Status</strong>
                            <div className="mt-1"><StatusBadge status={selectedControl.status || undefined} /></div>
                        </div>
                        <div className="col-md-2 mb-2"><strong>Frequency</strong><div>{formatValue(selectedControl.frequency)}</div></div>
                        <div className="col-md-2 mb-2"><strong>SLA (CET)</strong><div>{formatTime(selectedControl.slaCet)}</div></div>
                        <div className="col-md-2 mb-2"><strong>Expected Launch Time</strong><div>{formatTime(selectedControl.expectedLaunchTime)}</div></div>
                        <div className="col-md-3 mb-2"><strong>Actual Launch Time</strong><div>{formatTime(selectedControl.actualLaunchTime)}</div></div>
                    </div>
                    <div className="row mb-3">
                        <div className="col-md-3 mb-2"><strong>Launch Time Delta</strong><div>{formatValue(selectedControl.deltaLaunchTime)}</div></div>
                        <div className="col-md-3 mb-2"><strong>Expected End Time</strong><div>{formatTime(selectedControl.expectedEndTime)}</div></div>
                        <div className="col-md-3 mb-2"><strong>Actual End Time</strong><div>{formatTime(selectedControl.actualEndTime)}</div></div>
                        <div className="col-md-3 mb-2"><strong>End Time Delta</strong><div>{formatValue(selectedControl.deltaEndTime)}</div></div>
                    </div>

                    <div className="row text-center border rounded py-3 mb-3">
                        <div className="col"><strong>Total</strong><div>{formatValue(selectedControl.total)}</div></div>
                        <div className="col"><strong>Cancelled</strong><div>{formatValue(selectedControl.canceled)}</div></div>
                        <div className="col"><strong>Running</strong><div>{formatValue(selectedControl.running)}</div></div>
                        <div className="col"><strong>Validated</strong><div>{formatValue(selectedControl.validated)}</div></div>
                        <div className="col"><strong>Not Initiated</strong><div>{formatValue(selectedControl.not_instantiated)}</div></div>
                        <div className="col"><strong>Auto Closed</strong><div>{formatValue(selectedControl.autoclosed)}</div></div>
                    </div>

                    <h6 className="font-weight-bold p-2 mb-0 monitoring-source-details-heading">Source Details</h6>
                    {sourceDetailsLoading && <div className="p-3">Loading source details...</div>}
                    {!sourceDetailsLoading && (
                        <div className="table-responsive">
                            <table className="table table-bordered table-sm mb-0">
                                <thead>
                                    <tr>
                                        <th scope="col">Source Name</th>
                                        <th scope="col">Source Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {selectedSources.length > 0 ? selectedSources.map((source, index) => (
                                        <tr key={`${source.sourceName}-${index}`}>
                                            <td>{formatValue(source.sourceName)}</td>
                                            <td>
                                                <span
                                                    role={source.message ? 'button' : undefined}
                                                    tabIndex={source.message ? 0 : undefined}
                                                    onClick={() => {
                                                        const status = (source.status || '').toUpperCase();
                                                        if (source.message && (status.includes('ERROR') || status.includes('WARNING'))) {
                                                            onOpenSourceMessage?.(source.message);
                                                        }
                                                    }}
                                                >
                                                    <StatusBadge status={source.status} />
                                                </span>
                                            </td>
                                        </tr>
                                    )) : (
                                        <tr><td colSpan={2} className="text-center">No source details available</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}
        </div>
    );
}
