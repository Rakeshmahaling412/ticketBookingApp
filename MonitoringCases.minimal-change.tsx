import Grid from '../../Grid/Grid';
import { IMonitoringMergedControl } from '../../../services/Transformer/Monitoring/monitoring.service.transformer';
import { MonitoringService as DiscoveryMonitoringService } from '../../../services/Http/Discovery/monitoring.service';
import { DiscoveryTenantEnum } from '../../../services/Http/Discovery';
import { MonitoringService } from '../../../services/Http/Monitoring/monitoring.service';
import { useHistory } from "react-router-dom";
import { CellClickedEvent, ClientSideRowModelModule, ColumnsToolPanelModule, MenuModule, ModuleRegistry } from '@ag-grid-enterprise/all-modules';
import { BadgeColumnRenderer } from "../../Grid/CellRenderer";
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
    sourceStatus?: string;
    message?: string;
    status: string;
    sourceStates: string;
    sourceStatesColor: string;
    canceled: number | null;
    running: number | null;
    validated: number | null;
    notInstantiated: number | null;
    autoclosed: number | null;
    total: number | null;
    isSourceRow: boolean;
    parentControl?: string;
    isExpanded?: boolean;
    expectedLaunchTime?: string;
    actualLaunchTime?: string;
    deltaLaunchTime?: string;
    expectedEndTime?: string;
    actualEndTime?: string;
    deltaEndTime?: string;
    slaCet?: string;
    frequency?: string;
}

interface IMonitoringCasesProps {
    rowData: IMonitoringMergedControl[];
    isLoading: boolean;
    fromDate?: string;
    toDate?: string;
    heightSize: string;
    onOpenSourceMessage?: (message: string) => void;
}

const getMonitoringStatusBadgeClass = (status?: string | null) => {
    const normalizedStatus = (status || '').trim().toUpperCase();
    if (normalizedStatus === 'SUCCESS') {
        return 'badge-discreet-success';
    }
    if (normalizedStatus === 'PENDING') {
        return 'badge-discreet-warning';
    }
    if (normalizedStatus === 'FAILED') {
        return 'badge-discreet-danger';
    }
    return 'badge-discreet-info';
};

export default function MonitoringCases({ heightSize,rowData, isLoading, fromDate, toDate, onOpenSourceMessage }: IMonitoringCasesProps) {
    const history = useHistory();
    const intl = useIntl();
    const dispatch = useDispatch();
    const [controlDetails, setControlDetails] = useState<{ [controlName: string]: ISourceRow[] }>({});
    const [expandedControls, setExpandedControls] = useState<{ [controlName: string]: boolean }>({});
    const [selectedControlName, setSelectedControlName] = useState<string | null>(null);
    const [selectedSourceDetails, setSelectedSourceDetails] = useState<ISourceRow[]>([]);

    const formatTime = (value?: string) => {
        if (!value) {
            return '';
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

    const formatCellValue = (value: unknown) => {
        if (value === null || value === undefined || value === '') {
            return '-';
        }

        return value as string | number;
    };

    const buildSourceRows = (controlName: string, parentStatus: string, sources: ISourceRow[]): IControlRow[] => {
        return sources.map((source, index) => ({
            rowId: `source-${controlName}-${source.sourceName || index}`,
            control: controlName,
            source: source.sourceName || '-',
            sourceStatus: source.status || '-',
            status: parentStatus || '-',
            sourceStates: '',
            sourceStatesColor: 'badge-discreet-info',
            canceled: null,
            running: null,
            validated: null,
            notInstantiated: null,
            autoclosed: null,
            total: null,
            isSourceRow: true,
            parentControl: controlName,
            message: source.message || '-',
        }));
    };

    const gridRowData: IControlRow[] = useMemo(() => {
        return rowData.flatMap((control) => {
            const controlCode = control.controlName;
            const controlRow: IControlRow = {
                rowId: `control-${controlCode}`,
                control: controlCode,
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
                isSourceRow: false,
                message: '-',
                frequency: (control as any)?.frequency,
                expectedLaunchTime: (control as any)?.expectedLaunchTime,
                actualLaunchTime: (control as any)?.actualLaunchTime,
                deltaLaunchTime: (control as any)?.deltaLaunchTime,
                expectedEndTime: (control as any)?.expectedEndTime,
                actualEndTime: (control as any)?.actualEndTime,
                deltaEndTime: (control as any)?.deltaEndTime,
                slaCet: (control as any)?.slaCet,
            };

            if (!expandedControls[controlCode]) {
                return [controlRow];
            }

            return [controlRow, ...buildSourceRows(controlCode, control.status || '-', controlDetails[controlCode] || [])];
        });
    }, [controlDetails, expandedControls, rowData]);
       function formateDate(dateString: string) {
            const date = new Date(dateString);
            const milliseconds = date.getTime();
            return milliseconds;
        };

      const handleCellLink = (event: CellClickedEvent) => {
        if (event.data?.isSourceRow) {
            return;
        }

        const startDate = fromDate ;
        const endDate = toDate ;
        const statusName = event.colDef.headerName
        if (statusName !== undefined) {
            const listStatus = MonitoringServiceTransformer.getListStatusByEnum(statusName);
            if (listStatus.length > 0) {
                dispatch(getMenuItems(MenuType.GET_ACTIVE_MENU, '/ccm'));
                history.push('/ccm/search', {
                    controlName: event.data.control,
                    startDate: startDate? formateDate(startDate) : undefined,
                    endDate:endDate? formateDate(endDate) : undefined ,
                    listStatus: [...listStatus]
                });
            }
        }
    };

    

    const loadControlSources = (controlName: string) => {
        if (!controlName || !fromDate || !toDate || controlDetails[controlName]) {
            return;
        }

        DiscoveryMonitoringService.getSourcesDetails(DiscoveryTenantEnum.FOX, fromDate, toDate, controlName)
            .then((response) => {
                setControlDetails((prev) => {
                    const monitoringDetails = prev[controlName] || [];
                    const data = (response.data || []).map((item) => ({
                        sourceName: item.sourceName || '-',
                        status: item.status || '-',
                        startDate: item.startDate || '',
                        endDate: item.endDate || '',
                        controlDate: item.controlDate || '',
                        message: item.message || '',
                        monitoringDetail: monitoringDetails.find((el) => el.sourceName === item.sourceName)?.monitoringDetail || '-',
                    }));

                    return {
                        ...prev,
                        [controlName]: data,
                    };
                });
            })
            .catch(() => {
                setControlDetails((prev) => ({
                    ...prev,
                    [controlName]: [],
                }));
            });
    };

    const loadSelectedControlSources = (controlName: string) => {
        if (!controlName || !fromDate || !toDate) {
            setSelectedSourceDetails([]);
            return;
        }

        setSelectedSourceDetails([]);
        DiscoveryMonitoringService.getSourcesDetails(DiscoveryTenantEnum.FOX, fromDate, toDate, controlName)
            .then((response) => {
                const sourceDetails = (response.data || []).map((item) => ({
                    sourceName: item.sourceName || '-',
                    status: item.status || '-',
                    startDate: item.startDate || '',
                    endDate: item.endDate || '',
                    controlDate: item.controlDate || '',
                    message: item.message || '',
                }));
                setSelectedSourceDetails(sourceDetails.length > 0 ? sourceDetails : (controlDetails[controlName] || []));
            })
            .catch(() => {
                setSelectedSourceDetails(controlDetails[controlName] || []);
            });
    };

    const toggleControlExpansion = (controlName: string) => {
        if (!controlName) {
            return;
        }

        const isCurrentlyExpanded = !!expandedControls[controlName];
        const isCurrentlySelected = selectedControlName === controlName;

        setSelectedControlName(isCurrentlySelected ? null : controlName);
        if (!isCurrentlySelected) {
            loadSelectedControlSources(controlName);
        }

        if (isCurrentlyExpanded) {
            setExpandedControls({});
        } else {
            setExpandedControls({
                [controlName]: true,
            });

            if (!controlDetails[controlName]) {
                loadControlSources(controlName);
            }
        }
    };

    const columnDefs = [
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.controlname' }),
            field: 'control',
            cellRenderer: (params: ICellRendererParams) => {
                if (params.data?.isSourceRow) {
                    return '';
                }

                const controlName = params.data?.control;
                const isExpanded = !!expandedControls[controlName];
                const icon = isExpanded ? 'v' : '>';

                return (
                    <button
                        type="button"
                        className="btn btn-link p-0 text-left d-flex align-items-center h-100 w-100"
                        onClick={(evt) => {
                            evt.stopPropagation();
                            toggleControlExpansion(params.data?.control);
                        }}
                    >
                        <span className="mr-2">{icon}</span>
                        <span>{params.value}</span>
                    </button>
                );
            }
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.sourcing.source.name' }),
            field: 'source',
            valueFormatter: (params: any) => formatCellValue(params.value)
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.status' }),
            field: 'status',        
            cellRenderer: (params: ICellRendererParams) => {
                const row = params.data as IControlRow | undefined;

                if (!row?.isSourceRow) {
                    return formatCellValue(params.value);
                }

                const sourceStatus = (row.sourceStatus || '').toString().trim().toUpperCase();
                const isError = sourceStatus.includes('DONE_WITHERROR')|| sourceStatus.includes('DONE_WITHWARNING');

                return (
                    <div className="d-flex align-items-center justify-content-start w-100 text-left">
                        <span
                            className={isError ? 'font-weight-bolder' : undefined}
                            style={{ cursor: isError ? 'pointer' : 'default' }}
                            onClick={(evt) => {
                                if (!isError) {
                                    return;
                                }

                                evt.stopPropagation();
                                onOpenSourceMessage?.(row.message || '-');
                            }}
                        >
                            {formatCellValue(params.value)}
                        </span>
                    </div>
                );
            }
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.frequency' }),
            field: 'frequency',
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.canceled' }),
            field: 'canceled',
            cellRenderer: ((params: ICellRendererParams) => params.value === null ? '' : BadgeColumnRenderer(params, 'warning', true)),
            onCellClicked: (event: CellClickedEvent) => handleCellLink(event),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.running' }),
            field: 'running',
            cellRenderer: ((params: ICellRendererParams) => params.value === null ? '' : BadgeColumnRenderer(params, 'info', true)),
            onCellClicked: (event: CellClickedEvent) => handleCellLink(event),
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.validated' }),
            field: 'validated',
            cellRenderer: ((params: ICellRendererParams) => params.value === null ? '' : BadgeColumnRenderer(params, 'success', true)),
            onCellClicked: (event: CellClickedEvent) => handleCellLink(event),
        },
        // {
        //     headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.autoclosed' }),
        //     field: 'autoclosed',
        // },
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
            cellRenderer: (params: any) => params.value ? <span className={`badge badge-pill ${params.data?.sourceStatesColor || 'badge-discreet-info'}`}>{params.value}</span> : ''
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.expected.launch.time' }),
            field: 'expectedLaunchTime',
            valueFormatter: (params: any) => formatTime(params.value)
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.actual.launch.time' }),
            field: 'actualLaunchTime',
            valueFormatter: (params: any) => formatTime(params.value)
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.delta.launch.time' }),
            field: 'deltaLaunchTime',
            valueFormatter: (params: any) => formatTime(params.value)
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.expected.end.time' }),
            field: 'expectedEndTime',
            valueFormatter: (params: any) => formatTime(params.value)
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.actual.end.time' }),
            field: 'actualEndTime',
            valueFormatter: (params: any) => formatTime(params.value)
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.delta.end.time' }),
            field: 'deltaEndTime',
            valueFormatter: (params: any) => formatTime(params.value)
        },
        {
            headerName: intl.formatMessage({ id: 'dashboard.monitoring.case.sla.cet' }),
            field: 'slaCet',
        }
    ];

    useEffect(() => {
        if (!fromDate || !toDate) {
            return;
        }

        const payload = {
            startDate: fromDate.slice(0, 10),
            endDate: toDate.slice(0, 10)
        };
        setExpandedControls({});
        MonitoringService.getCountCasesBySources(payload).then((reponse) => {
            const result: { [controlName: string]: ISourceRow[] } = {};
            for (const el of reponse.data || []) {
                result[el.control] = el.source.map((source) => ({
                    sourceName: source.scopeDetail,
                    monitoringDetail: source.monitoringDetail,
                    status: '',
                    startDate: '',
                    endDate: '',
                    controlDate: '',
                    message: ''
                }));
            }
            setControlDetails(result);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fromDate, toDate]);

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
            {selectedControlName && rowData.some((control) => control.controlName === selectedControlName) && (
                <div className="card mt-3 p-3">
                    {rowData.filter((control) => control.controlName === selectedControlName).map((control) => (
                        <div key={control.controlName}>
                            <div className="d-flex align-items-center justify-content-between mb-3">
                                <h5 className="mb-0">Control Details - {control.controlName}</h5>
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary btn-sm"
                                    onClick={() => setSelectedControlName(null)}
                                >
                                    Close
                                </button>
                            </div>
                            <div className="d-flex flex-wrap justify-content-between mb-3">
                                <div className="p-2"><strong>Control Status</strong><div><span className={`badge badge-pill ${getMonitoringStatusBadgeClass(control.status)}`}>{formatCellValue(control.status)}</span></div></div>
                                <div className="p-2"><strong>Frequency</strong><div>{formatCellValue(control.frequency)}</div></div>
                                <div className="p-2"><strong>SLA (CET)</strong><div>{formatCellValue(control.slaCet)}</div></div>
                                <div className="p-2"><strong>Expected Launch Time</strong><div>{formatTime(control.expectedLaunchTime)}</div></div>
                                <div className="p-2"><strong>Actual Launch Time</strong><div>{formatTime(control.actualLaunchTime)}</div></div>
                                <div className="p-2"><strong>Launch Time Delta</strong><div>{formatTime(control.deltaLaunchTime)}</div></div>
                                <div className="p-2"><strong>Expected End Time</strong><div>{formatTime(control.expectedEndTime)}</div></div>
                                <div className="p-2"><strong>Actual End Time</strong><div>{formatTime(control.actualEndTime)}</div></div>
                                <div className="p-2"><strong>End Time Delta</strong><div>{formatTime(control.deltaEndTime)}</div></div>
                            </div>
                            <div className="d-flex flex-wrap justify-content-around border rounded p-3 mb-3 text-center">
                                <div className="p-2"><strong>Total</strong><div>{formatCellValue(control.total)}</div></div>
                                <div className="p-2"><strong>Cancelled</strong><div>{formatCellValue(control.canceled)}</div></div>
                                <div className="p-2"><strong>Running</strong><div>{formatCellValue(control.running)}</div></div>
                                <div className="p-2"><strong>Validated</strong><div>{formatCellValue(control.validated)}</div></div>
                                <div className="p-2"><strong>Not Initiated</strong><div>{formatCellValue(control.not_instantiated)}</div></div>
                                <div className="p-2"><strong>Auto Closed</strong><div>{formatCellValue(control.autoclosed)}</div></div>
                            </div>
                            <h5 className="mb-2">Source Details</h5>
                            <table className="table table-bordered table-sm mb-0">
                                <thead>
                                    <tr>
                                        <th>Source Name</th>
                                        <th>Source Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {selectedSourceDetails.length > 0 ? selectedSourceDetails.map((source, index) => (
                                        <tr key={`${source.sourceName}-${index}`}>
                                            <td>{source.sourceName}</td>
                                            <td><span className={`badge badge-pill ${getMonitoringStatusBadgeClass(source.status)}`}>{formatCellValue(source.status)}</span></td>
                                        </tr>
                                    )) : (
                                        <tr>
                                            <td colSpan={2} className="text-center">No source details available</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
