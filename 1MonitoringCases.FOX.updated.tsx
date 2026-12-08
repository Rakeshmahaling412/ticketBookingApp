import Grid from '../../Grid/Grid';
import { IMonitoringMergedControl } from '../../../services/Transformer/Monitoring/monitoring.service.transformer';
import { MonitoringService as DiscoveryMonitoringService } from '../../../services/Http/Discovery/monitoring.service';
import { DiscoveryTenantEnum } from '../../../services/Http/Discovery';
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

export default function MonitoringCases({ heightSize,rowData, isLoading, fromDate, toDate, onOpenSourceMessage }: IMonitoringCasesProps) {
    const history = useHistory();
    const intl = useIntl();
    const dispatch = useDispatch();
    const [controlDetails, setControlDetails] = useState<{ [controlName: string]: ISourceRow[] }>({});
    const [expandedControls, setExpandedControls] = useState<{ [controlName: string]: boolean }>({});
    const [selectedControl, setSelectedControl] = useState<string>('');
    const [isSourceDetailsLoading, setIsSourceDetailsLoading] = useState(false);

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

    const gridRowData: IControlRow[] = useMemo(() => {
        return rowData.map((control) => {
            const controlCode = control.controlName;
            return {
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
        });
    }, [rowData]);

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
        if (!controlName || !fromDate || !toDate) {
            return;
        }

        setIsSourceDetailsLoading(true);
        DiscoveryMonitoringService.getSourcesDetails(DiscoveryTenantEnum.FOX, fromDate, toDate, controlName)
            .then((response) => {
                const data: ISourceRow[] = (response.data || []).map((item) => ({
                    sourceName: item.sourceName || '-',
                    status: item.status || '-',
                    startDate: item.startDate || '',
                    endDate: item.endDate || '',
                    controlDate: item.controlDate || '',
                    message: item.message || '',
                }));

                setControlDetails((prev) => ({
                    ...prev,
                    [controlName]: data,
                }));
            })
            .catch(() => {
                setControlDetails((prev) => ({
                    ...prev,
                    [controlName]: [],
                }));
            })
            .finally(() => {
                setIsSourceDetailsLoading(false);
            });
    };

    const toggleControlExpansion = (controlName: string) => {
        if (!controlName) {
            return;
        }

        const isCurrentlyExpanded = !!expandedControls[controlName];

        if (isCurrentlyExpanded) {
            setExpandedControls({});
            setSelectedControl('');
            return;
        }

        setExpandedControls({
            [controlName]: true,
        });
        setSelectedControl(controlName);
        loadControlSources(controlName);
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

    const sourceDetailsColumnDefs = [
        {
            headerName: 'Source Name',
            field: 'sourceName',
            flex: 1,
            minWidth: 110,
            valueFormatter: (params: any) => formatCellValue(params.value),
        },
        {
            headerName: 'Status',
            field: 'status',
            flex: 1,
            minWidth: 110,
            valueFormatter: (params: any) => formatCellValue(params.value),
        },
        {
            headerName: 'Started',
            field: 'startDate',
            flex: 1,
            minWidth: 110,
            valueFormatter: (params: any) => formatCellValue(params.value),
        },
        {
            headerName: 'Ended',
            field: 'endDate',
            flex: 1,
            minWidth: 110,
            valueFormatter: (params: any) => formatCellValue(params.value),
        },
        {
            headerName: 'Control Date',
            field: 'controlDate',
            flex: 1,
            minWidth: 110,
            valueFormatter: (params: any) => formatCellValue(params.value),
        },
        {
            headerName: 'Message',
            field: 'message',
            flex: 1,
            minWidth: 110,
            valueFormatter: (params: any) => formatCellValue(params.value),
        },
    ];

    useEffect(() => {
        setExpandedControls({});
        setSelectedControl('');
        setControlDetails({});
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
            {selectedControl && (
                <div className="mt-3">
                    <h5>Source Details - {selectedControl}</h5>
                    <Grid
                        gridId="monitoring-source-details-grid"
                        heightSize="sm"
                        rowData={controlDetails[selectedControl] || []}
                        columnDefs={sourceDetailsColumnDefs}
                        isLoading={isSourceDetailsLoading}
                        fitColumnsToWidth
                        additionalProps={{
                            immutableData: true,
                            suppressScrollOnNewData: true,
                            getRowNodeId: (data: ISourceRow) => `${selectedControl}-${data.sourceName}`,
                        }}
                    />
                </div>
            )}
        </div>
    );
}
