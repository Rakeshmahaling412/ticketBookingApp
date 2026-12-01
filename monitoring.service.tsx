import { ApiName } from "../../..";
import { HttpService } from "../../common/http-common";

const getHttp = () => HttpService.getInstance(ApiName.DISCOVERY);

const monitoring = 'monitoring/api/v1';

interface IGetControlSourceResponse {
    sourceName: string;
    status: string;
    
    startDate: string;
    endDate: string;
    controlDate: string;

    message: string;
}


export const getSourcesDetails = (
    tenants: string,
    from: string,
    to: string,
    controlName: string
) => {
    const url = `${monitoring}/tenants/${tenants}/monitoring/datasets/{datasetName}/sources?from=${from}&to=${to}&controlName=${controlName}`;
    return getHttp().get<IGetControlSourceResponse[]>(url);
};

export const MonitoringService = {
    getSourcesDetails
};