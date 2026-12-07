export interface SiteConfigurationTarget {
    legacyApiBaseUrl: string;
    workspaceId: string;
    siteId: string;
    siteKey: string;
    pluginKey: string;
    connection?: {
        workspaceApiMode?: unknown;
        platformApiBaseUrl?: unknown;
        platformConfigUrl?: unknown;
        workspaceId?: string;
        accountId?: string;
        siteId?: string;
    };
}
export interface SiteConfigurationResult<T> {
    accountId: string;
    workspaceId?: string;
    siteId: string;
    name: string;
    domain: string;
    subscriptionType?: "PROFESSIONAL" | "AGENCY";
    settings: T;
    revision?: number;
}
export declare function getSitePluginSettings<T>(target: SiteConfigurationTarget, fetcher?: typeof fetch): Promise<SiteConfigurationResult<T>>;
export declare function putSitePluginSettings<T>(target: SiteConfigurationTarget, settings: T, fetcher?: typeof fetch): Promise<T>;
export declare class SitePluginServiceError extends Error {
    readonly code: "site_service_not_authorized" | "site_service_conflict" | "site_service_failed";
    constructor(code: "site_service_not_authorized" | "site_service_conflict" | "site_service_failed");
}
export interface SitePluginServiceRequest {
    serviceBaseUrl: string;
    path: string;
    method: "GET" | "POST" | "PUT" | "DELETE";
    body?: unknown;
    signal?: AbortSignal;
}
/** Use the connected site's key for a separately configured platform service. */
export declare function requestSitePluginService<T>(target: SiteConfigurationTarget, request: SitePluginServiceRequest, fetcher?: typeof fetch): Promise<T>;
