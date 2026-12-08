import { useEffect, useMemo, useState, VFC } from 'react';
import 'ag-grid-enterprise';
import 'ag-grid-community/dist/styles/ag-grid.css';
import '@sg-bootstrap/ag-grid-theme/dist/27-standard.css';
import { AgGridReact, AgGridReactProps } from 'ag-grid-react';
import { Column, ColumnApi, GridApi, GridOptions } from 'ag-grid-community';
import { ColumnRowGroupChangedEvent, FilterChangedEvent, GridReadyEvent } from 'ag-grid-community/dist/lib/events';
import { DefaultOption, GetMainMenuItems } from './GridOptions';
import { DefaultColDef } from './ColumnOptions';
import { useIntl } from 'react-intl';
import './Grid.scss';
import {findValueByKey, isEmptyString} from '../../helpers/util';
import { GRID_STATE_LS } from '../../helpers/localstorage-util';

enum HeightSizeEnum {
    'sm',
    'sm-fixed',
    'md',
    'lg',
    'xl',
}

export enum GridModeEnum {
    CELL= 'cell',
    TOOLTIP = 'tooltip'
}

interface GridState {
    columnDefs: any;
    rowData?: any;
    isLoading: boolean;
    heightSize?: HeightSizeEnum | string;
    options?: GridOptions;
    columnsSizeStrategy?: 'autoSizeByColumns';
    skipSizeStrategyColumnsIds?: string[];
    additionalProps?: any;
    gridId: any;
    onRowGroupOpened?: any;
    isGroupOpenByDefault?: any;
    updateCurrentPage?: any;
    defaultPageNumber?: number;
    excelStyles?: any[];
    controlCodeSearcheCase?: any;
    preferenceKey?: string;
    fitColumnsToWidth?: boolean;
}

interface ColumnStates {
    [key: number]: string;
}

interface GridModel {
    [gridId: string]: {
        [keyGridState: string]: {
            columnStates: ColumnStates;
        };
    };
}

const Grid: VFC<GridState> = (props) => {
    const [gridApi, setGridApi] = useState<GridApi>();
    const intl = useIntl();
    const [gridProps, setGridProps] = useState<AgGridReactProps>({});

    const heightClassName = props.heightSize ? (props.heightSize in HeightSizeEnum ? `grid-size-${props.heightSize}` : props.heightSize) : 'grid-size-md';
    const [localState, setLocalState] = useState(new Map(JSON.parse(localStorage.getItem(props.gridId) || '[]')));

    useEffect(() => {
        handleGridOverlay();
    }, [props.isLoading, props.rowData, props.defaultPageNumber, gridApi]);

    const handleGridReady = (params: GridReadyEvent) => {
        setGridApi(params.api);
        handleGridOverlay();

        onRestoreState(params);
    };

    const handleGridOverlay = () => {
        if (!gridApi) return;

        if (props.isLoading) {
            gridApi.showLoadingOverlay();
        } else if (gridApi.getDisplayedRowCount() !== 0) {
            gridApi.hideOverlay();
        } else {
            gridApi.showNoRowsOverlay();
        }
    }

    const autoSizeByColumns = (gridColumnApi: ColumnApi) => {
        const allColumns = gridColumnApi.getAllColumns()?.filter(column => !props.skipSizeStrategyColumnsIds?.includes(column.getColId())) ?? [];
        gridColumnApi.autoSizeColumns(allColumns, false);
    };

    const handleFilterChanged = (params: FilterChangedEvent) => {
        handleGridOverlay();
        const filterState = params.api?.getFilterModel();
        if (filterState) {
            if (props.gridId === 'controlCases') {
                // do not store status filter column
                if (!filterState['status']) {
                    localStorage.setItem('controlCasesFilterState', JSON.stringify(filterState));
                }
            } else {
                setLocalState((prev) => ({...prev, filterState}));
            }

            if (props.additionalProps?.hasOwnProperty('autoGroupColumnDef')) {
                params.api.deselectAll();
            }
        }
    };

    const onSaveGridColumnState = (params: GridReadyEvent) => {
        const columnState: any = params.columnApi
            .getColumnState()
            .filter((el) => !/ag-Grid-AutoColumn.*/gi.test(el.colId))
            .map((el) => ({ ...el, rowGroup: false }));
        const columnGroupState: { groupId: string; open?: boolean }[] = params.columnApi.getColumnGroupState() || [];
        if (columnGroupState.length === 0 && params.type === 'columnRowGroupChanged') {
            (params as ColumnRowGroupChangedEvent).columns?.map((col) => ({ groupId: col.getColId() })).forEach((el) => columnGroupState.push(el));
        }

        let keyGridState;
        if (params) {
            keyGridState = getGridPartitionKey(props.gridId, params);
        } else {
            keyGridState = getGridPartitionKey(props.gridId, props.controlCodeSearcheCase);
        }

        if (columnState && keyGridState) {
            updateGridView({ columnState, columnGroupState }, keyGridState);
        }
    };

    const setFiltersData = (filterState: string, params: GridReadyEvent) => {
        let filters = JSON.parse(filterState);
        for (let filterKey in filters) {
            if (filters.hasOwnProperty(filterKey)) {
                params.api.getFilterInstance(filterKey)?.setModel(filters[filterKey]);
            }
        }
        if (filters && !props.isLoading) {
            params.api.onFilterChanged();
        }
    };

    const handleRowDataChanged = (params: GridReadyEvent) => {
        onRestoreState(params);
        const localStorageMap = localStorage.getItem(props.gridId);
        if (localStorageMap != null) {
            const cachedView = new Map(JSON.parse(localStorageMap));

            const columnState = JSON.stringify(cachedView.get('columnState'));
            const columnGroupState = JSON.stringify(cachedView.get('columnGroupState'));
            const filterState = JSON.stringify(cachedView.get('filterState'));
            if (columnState) {
                params.columnApi?.applyColumnState({
                    state: JSON.parse(columnState),
                    applyOrder: true
                });
            }
            if (columnGroupState) {
                const groups = JSON.parse(columnGroupState);
                params.columnApi.addRowGroupColumns(groups.map((el: any) => el.groupId));
            }
            if (filterState) {
                setFiltersData(filterState, params);
            }
        }

        if (props.gridId === 'controlCases') {
            const fs = localStorage.getItem('controlCasesFilterState');
            if (fs) {
                setFiltersData(fs, params);
            }
        }

        handleGridOverlay();

        if (props.columnsSizeStrategy === 'autoSizeByColumns') {
            autoSizeByColumns(params.columnApi);
        }
        if (props.defaultPageNumber) {
            gridApi?.paginationGoToPage(props.defaultPageNumber);
        }
    };

    const onPaginationChanged = () => {
        if (props.updateCurrentPage && gridApi && gridApi.paginationGetTotalPages() > 1) {
            props.updateCurrentPage(gridApi?.paginationGetCurrentPage());
        }
    };

    const onRestoreState = (params: GridReadyEvent) => {
        const key: string = isEmptyString(props.preferenceKey) ? props.gridId : props.preferenceKey;
        const keyGridState = params ? getGridPartitionKey(props.gridId, params) : getGridPartitionKey(props.gridId, props.controlCodeSearcheCase);
        try {
            const state = JSON.parse(localStorage.getItem(GRID_STATE_LS) || '{}');
            if (keyGridState in state[key]) {
                const newState = state[key][keyGridState].columnStates.map((el: any) => ({...el, rowGroup: false})) || params.columnApi.getColumnState();
                params.columnApi.applyColumnState({
                    state: newState,
                    applyOrder: true,
                    defaultState: { rowGroup: false }
                });

                const groups = state[key][keyGridState].columnGroupState || [];
                params.columnApi.addRowGroupColumns(groups.map((el: { groupId: string; }) => el.groupId));
            }
        } catch (error) {
        }
    }

    const excelStyles = useMemo(() => {
        return [
            {
                id: 'header',
                interior: {
                    color: '#aaaaaa',
                    pattern: 'Solid',
                },
            },
            {
                id: 'body',
                interior: {
                    color: '#dddddd',
                    pattern: 'Solid',
                },
            },
        ];
    }, []);

    const options: GridOptions = useMemo(() => {
        const { onGridReady, onFilterChanged, onRowDataChanged, ...options } = props.options || {};
        setGridProps((prev) => ({
            ...prev,
            onGridReady: (params: GridReadyEvent) => {
                handleGridReady(params);

                if (props.fitColumnsToWidth) {
                    params.api.sizeColumnsToFit();
                }

                if (typeof props.options?.onGridReady === 'function') {
                    props.options.onGridReady(params);
                }
            },
            onFilterChanged: (params: FilterChangedEvent) => {
                handleFilterChanged(params);

                if (typeof props.options?.onFilterChanged === 'function') {
                    props.options.onFilterChanged(params);
                }
            },
            onRowDataChanged: (params: GridReadyEvent) => {
                handleRowDataChanged(params);

                if (typeof props.options?.onRowDataChanged === 'function') {
                    props.options.onRowDataChanged(params);
                }
            }
        }));

        return {
            ...options
        };

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [props.options]);

    const updateGridView = (state: any, partitionKey: any) => {
        const { columnState: columnStatesGrid, columnGroupState } = state;
        if (!partitionKey || props.isLoading || !columnStatesGrid) return;

        const columnStates = columnStatesGrid;

        if (!columnStates || !partitionKey) return;

        const gridViewStateString = localStorage.getItem(GRID_STATE_LS);
        let gridViewState: any = {};

        if (gridViewStateString) {
            gridViewState = JSON.parse(gridViewStateString);
        }

        const key: string = isEmptyString(props.preferenceKey) ? props.gridId : props.preferenceKey;

        if (!gridViewState[key]) {
            gridViewState[key] = {};
        }

        gridViewState[key][partitionKey] = {
            columnStates: columnStates,
            columnGroupState
        };

        localStorage.setItem(GRID_STATE_LS, JSON.stringify(gridViewState));
    };

    const getGridPartitionKey = (gridId: any, params: GridReadyEvent) => {
        let partitionKey = null;
        switch (gridId) {
            case 'searchControlCases':
                if (params.api && !props.isLoading && params) {
                    const data = props.rowData || params.api.getDisplayedRowAtIndex(0)?.data || [...(params.api.getDisplayedRowAtIndex(0)?.allLeafChildren || [])].shift()?.data;
                    partitionKey = findValueByKey(data, 'logicalId');
                }
                return partitionKey;
            case 'casesByControl':
                if (params.api && !props.isLoading && params && props.controlCodeSearcheCase) {
                    partitionKey = props.controlCodeSearcheCase;
                }
                return partitionKey;

            default:
                break;
        }
    };

    useEffect(() => {
        if (props.isLoading || !localState || Object.keys(localState).length === 0) return;

        localStorage.setItem(props.gridId, JSON.stringify(Array.from(Object.entries(localState))));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [localState]);

    return (
        <div className={`w-100 grid-min-height ${heightClassName}`}>
            <div className="ag-theme-sg-bootstrap h-100">
                <AgGridReact
                    columnDefs={props.columnDefs}
                    rowData={gridApi ? props.rowData : undefined}
                    defaultColDef={DefaultColDef}
                    overlayNoRowsTemplate={'<span class="ag-overlay-no-rows-center">No rows to show</span>'}
                    overlayLoadingTemplate={'<span class="ag-overlay-loading-center">Loading...</span>'}
                    gridOptions={{ ...DefaultOption, ...options }}
                    getMainMenuItems={(params) => GetMainMenuItems(params, intl)}
                    onRowGroupOpened={props.onRowGroupOpened}
                    onGridSizeChanged={(params) => {
                        if (props.fitColumnsToWidth) {
                            params.api.sizeColumnsToFit();
                        }
                    }}
                    onPaginationChanged={onPaginationChanged}
                    isGroupOpenByDefault={props.isGroupOpenByDefault}
                    onSortChanged={onSaveGridColumnState}
                    onColumnVisible={onSaveGridColumnState}
                    onColumnPinned={onSaveGridColumnState}
                    onColumnResized={onSaveGridColumnState}
                    onColumnMoved={onSaveGridColumnState}
                    onColumnRowGroupChanged={onSaveGridColumnState}
                    onColumnValueChanged={onSaveGridColumnState}
                    excelStyles={props.excelStyles || excelStyles}
                    {...gridProps}
                    {...props.additionalProps}
                />
            </div>
        </div>
    );
};

export default Grid;
