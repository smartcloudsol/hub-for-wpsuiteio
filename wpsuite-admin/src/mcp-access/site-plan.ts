import { getWpSuite, getBackendProfileContext } from "@smart-cloud/wpsuite-core";
import { useQuery } from "@tanstack/react-query";
import { fetchSiteInfoWithSiteKey } from "../license-handler/site-info";
import { resolveAdminPlatformConnection } from "../platform-connection";

export function useMcpSitePlan(active: boolean) {
  const site = getWpSuite()?.siteSettings;
  const profile = getBackendProfileContext();
  const workspace = site?.workspaceId || site?.accountId;
  return useQuery({
    queryKey: ["hub-mcp-site-plan", workspace, site?.siteId, site?.workspaceApiMode, site?.platformApiBaseUrl, site?.platformConfigUrl,
      profile?.id, profile?.generation, profile?.bindingRevision],
    enabled: active && !!workspace && !!site?.siteId && !!site.siteKey,
    retry: false, staleTime: 60_000,
    queryFn: async () => {
      if (!site || !site.siteKey) throw new Error("Missing site connection");
      const { apiBaseUrl } = resolveAdminPlatformConnection(site);
      const info = await fetchSiteInfoWithSiteKey(site, apiBaseUrl, site.siteKey);
      if (info.subscriptionType === "PROFESSIONAL") return "PRO";
      if (info.subscriptionType === "AGENCY") return "AGENCY";
      if (info.subscriptionType == null || info.subscriptionType === "FREE") return "FREE";
      throw new Error("Unknown site plan");
    },
  });
}
