import { getWpSuite } from "@smart-cloud/wpsuite-core";

export interface McpSecurityStatus {
  mode: "OPEN" | "PROTECTED" | "PROTECTED_REQUIRED";
  identity_configured: boolean;
  access_ready: boolean;
  identity_source: "provider" | "manual" | "none";
  region: string;
  user_pool_id: string;
  issuer: string;
  jwks_url: string;
  provider_configured: boolean;
  provider_region: string;
  provider_user_pool_id: string;
  group_role_count: number;
  client_count: number;
  enforce_scopes: boolean;
  oauth_resource_uri: string;
  audience_validation: boolean;
  resource_bound_scopes: string[];
  unknown_client_policy: "deny" | "reader" | "human-role";
  approval_ttl_seconds: number;
}

export interface McpSecuritySettings {
  identity_provider: { provider: "amazon-cognito"; prefer_manual: boolean; manual: { region: string; user_pool_id: string } };
  group_roles: Record<string, string>;
  profiles?: Record<string, { label: string; permissions: string[] }>;
  clients: Array<{
    label: string;
    client_id: string;
    role_ceiling: string;
    scope_mode: "token" | "allowlist" | "deny" | "invalid";
    scopes: string[];
  }>;
  oauth_resource_uri: string;
  enforce_scopes: boolean;
  restrict_cross_author_proposals?: boolean;
  unknown_client_policy: "deny" | "reader" | "human-role";
  approval_ttl_seconds: number;
}

export interface McpAccessConfiguration {
  settings: McpSecuritySettings;
  status: McpSecurityStatus;
  invariants: { direct_agent_publish: false; human_confirmation_required: true; can_manage_proposal_restriction?: boolean; relay_scope_without_direct_resource?: boolean; supported_roles: string[]; supported_scopes: string[]; operation_permissions?: Record<string, string>; role_templates?: Record<string, string[]> };
}

async function request(endpoint: string, method: "GET" | "POST", settings?: McpSecuritySettings, signal?: AbortSignal): Promise<McpAccessConfiguration> {
  const url = new URL(endpoint, window.location.href);
  if (url.origin !== window.location.origin) throw new Error("Invalid WordPress REST endpoint.");
  const response = await fetch(url, {
    method, signal, credentials: "same-origin", cache: "no-store",
    headers: { "Content-Type": "application/json", "X-WP-Nonce": getWpSuite()?.nonce ?? "" },
    ...(settings && { body: JSON.stringify(settings) }),
  });
  const reply = await response.json().catch(() => undefined);
  if (!response.ok || !reply?.settings || !reply?.status || !reply?.invariants) {
    throw new Error(typeof reply?.message === "string" ? reply.message : `WordPress MCP settings (HTTP ${response.status})`);
  }
  return reply;
}
export const loadMcpAccess = (endpoint: string, signal: AbortSignal) => request(endpoint, "GET", undefined, signal);
export const saveMcpAccess = (endpoint: string, settings: McpSecuritySettings) => request(endpoint, "POST", settings);
