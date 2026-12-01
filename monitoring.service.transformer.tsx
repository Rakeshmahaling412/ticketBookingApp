import { filterCasesStatus } from "../../../helpers/CCM/control-cases-utils";
import { IMonitoringAggregatedSource, IMonitoringControl } from "../../Http/Monitoring/monitoring.service";

interface IMonitoringAggregatedSourceRaw extends Partial<IMonitoringAggregatedSource> {
    controlName: string;
    casesStatusCount?: number;
    pendingSourcesCount?: number;
}

export interface IMonitoringControlSummary {
    controlName: string;
    total: number;
    canceled: number;
    running: number;
    validated: number;
    not_instantiated: number;
    autoclosed: number;
    frequency:string;
    expectedLaunchTime?: string;
    actualLaunchTime?: string;
    deltaLaunchTime?: string;
    expectedEndTime?: string;
    actualEndTime?: string;
    deltaEndTime?: string;
    slaCet?: string;
}

export interface IMonitoringMergedControl {
    controlName: string;
    casesStatusCount: number;
    totalSourceCount: number | null;
    executedSourcesCount: number | null;
    status: string | null;
    sourceStates: string;
    sourceStatesColor: string;
    total: number;
    canceled: number;
    running: number;
    validated: number;
    not_instantiated: number;
    autoclosed: number;
    expectedLaunchTime?: string;
    frequency?: string;
    actualLaunchTime?: string;
    deltaLaunchTime?: string;
    expectedEndTime?: string;
    actualEndTime?: string;
    deltaEndTime?: string;
    slaCet?: string;
}

export const MonitoringServiceTransformer = {
    getTransformedCaseStatus,
    getListStatusByEnum,
    mergeControlCasesWithSources
}

function getListStatusByEnum(status:string) {
    let tmpResult = filterCasesStatus.find((item) => item.label === status )?.key;
    if(tmpResult){
        return [tmpResult];
    }
    return [];
}

function getTransformedCaseStatus(controls: IMonitoringControl[]): IMonitoringControlSummary[] {
    const result: IMonitoringControlSummary[] = [];
    const controlName = 'controlName';
    const casesStatusCount = 'casesStatusCount';
    const listStatus = 'listStatus';
    const statusLabel = 'statusName';
    const count = 'count';

    controls.forEach((caseStatus: any) => {
        let canceled = 0;
        let running = 0;
        let validated = 0;
        let not_instantiated = 0;
        let autoclosed = 0;
        caseStatus[listStatus].forEach((status: any) => {
            switch (status[statusLabel]) {
                case 'cancelling':
                case 'validating':
                case 'validation-requested':
                case 'cancel-requested':
                case 'processing-workflow':
                    running = running + status[count];
                    break;
                case 'completed':
                case 'Completed':
                    validated = validated + status[count];
                    autoclosed = status['autoClosedCount'] || 0;
                    break;
                case 'canceled':
                    canceled = status[count];
                    break;
                case 'instantiating':
                    not_instantiated = status[count];
                    break;  
            }
        });

        result.push({
            controlName: caseStatus[controlName],
            total: caseStatus[casesStatusCount],
            canceled: canceled,
            running: running,
            validated: validated,
            autoclosed: autoclosed,
            not_instantiated: not_instantiated,
            frequency:caseStatus.frequency,
            expectedLaunchTime: caseStatus.expected_launch_time,
            actualLaunchTime: caseStatus.actual_launch_time,
            deltaLaunchTime: caseStatus.delta_launch_time,
            expectedEndTime: caseStatus.expected_end_time,
            actualEndTime: caseStatus.actual_end_time,
            deltaEndTime: caseStatus.delta_end_time,
            slaCet: caseStatus.sla_cet
        });
    });

    return result;
}

function mergeControlCasesWithSources(
    controls: IMonitoringControlSummary[],
    aggregatedSources: IMonitoringAggregatedSourceRaw[],
): IMonitoringMergedControl[] {
    const controlsByName = new Map<string, IMonitoringControlSummary>(
        controls
            .filter((control) => !!control.controlName)
            .map((control) => [control.controlName, control]),
    );

    return aggregatedSources
        .filter((aggregatedSource) => !!aggregatedSource.controlName)
        .map((aggregatedSource) => {
        const controlSummary = controlsByName.get(aggregatedSource.controlName);
        const totalSourceCount = aggregatedSource.totalSourceCount ?? aggregatedSource.pendingSourcesCount ?? null;
        const executedSourcesCount = aggregatedSource.executedSourcesCount ?? null;
        const sourceStates = getSourceStates(totalSourceCount, executedSourcesCount);

        return {
            controlName: aggregatedSource.controlName,
            casesStatusCount: aggregatedSource.casesStatusCount ?? 0,
            totalSourceCount,
            executedSourcesCount,
            status: aggregatedSource.status ?? null,
            sourceStates: sourceStates.label,
            sourceStatesColor: sourceStates.color,
            total: controlSummary?.total ?? 0,
            canceled: controlSummary?.canceled ?? 0,
            running: controlSummary?.running ?? 0,
            validated: controlSummary?.validated ?? 0,
            autoclosed: controlSummary?.autoclosed ?? 0,
            not_instantiated: controlSummary?.not_instantiated ?? 0,
            frequency: controlSummary?.frequency,
            expectedLaunchTime: controlSummary?.expectedLaunchTime,
            actualLaunchTime: controlSummary?.actualLaunchTime,
            deltaLaunchTime: controlSummary?.deltaLaunchTime,
            expectedEndTime: controlSummary?.expectedEndTime,
            actualEndTime: controlSummary?.actualEndTime,
            deltaEndTime: controlSummary?.deltaEndTime,
            slaCet: controlSummary?.slaCet,
        };
    });
}

function getSourceStates(totalSourceCount: number | null, executedSourcesCount: number | null): { label: string; color: string } {
    if (totalSourceCount === null || executedSourcesCount === null) {
        return { label: "N/A", color: "badge-discreet-info" };
    }

    const safeTotal = Math.max(totalSourceCount, 0);
    const safeExecuted = Math.max(executedSourcesCount, 0);

    if (safeTotal === 0) {
        return { label: "0/0", color: "badge-discreet-info" };
    }

    if (safeExecuted >= safeTotal) {
        return { label: `${safeExecuted}/${safeTotal}`, color: "badge-discreet-success" };
    }

    if (safeExecuted === 0) {
        return { label: `${safeExecuted}/${safeTotal}`, color: "badge-discreet-danger" };
    }

    return { label: `${safeExecuted}/${safeTotal}`, color: "badge-discreet-warning" };
}