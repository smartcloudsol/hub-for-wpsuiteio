import { Code, List, Text, Title } from "@mantine/core";
import { __ } from "@wordpress/i18n";
import { TEXT_DOMAIN } from "@smart-cloud/wpsuite-core";

export const ADMIN_MCP_HELP_ID = "admin-mcp-permissions";

export function AdminAccessHelp() {
  return <>
    <Title order={2} id={ADMIN_MCP_HELP_ID}>{__("How Admin MCP permissions work", TEXT_DOMAIN)}</Title>
    <Text>{__("Authentication identifies the human represented by the access token. Authorization combines that human's mapped Cognito group role with the OAuth client's maximum role and, when enabled, the token scopes. The Site Contract then validates the concrete content operation independently.", TEXT_DOMAIN)}</Text>
    <List withPadding spacing="xs" mt="md">
      <List.Item>{__("Open mode is backward compatible: tokens are not required, but only read, draft and proposal operations are available.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Protected mode requires a valid Cognito access token, a mapped group and an allowed client before any Composer tool is exposed.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Required mode is selected by the active Site Contract. Incomplete identity configuration closes MCP access instead of falling back to Open.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Reader inspects content; Contributor also creates drafts and proposals; Publisher may additionally request a human publish review and, when the Site Contract explicitly enables it, publish a governed image to the Media Library. No role can publish normal content directly through MCP.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Use a separate Cognito App Client for every security-relevant agent class. Client ceilings only reduce the authority granted by the human's groups.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Bearer tokens are validated request-locally and are never stored in WordPress or the audit log.", TEXT_DOMAIN)}</List.Item>
    </List>
    <Title order={3} mt="md">{__("Identity provider resolution", TEXT_DOMAIN)}</Title>
    <Text>{__("Composer shows the effective AWS Region, User Pool ID, issuer, and JWKS URL it will use at runtime. Resolved automatically means a trusted WP Suite integration supplied the values through the Composer provider filter. Resolved from manual configuration means the local fallback fields are active. If neither source resolves to a valid region and pool ID, the fields become required and saving is rejected until both are complete.", TEXT_DOMAIN)}</Text>
    <Text size="sm">{__("Region is the AWS region containing the User Pool, for example eu-central-1. User Pool ID is the pool identifier, for example eu-central-1_AbCd1234; it is not an App Client ID, Identity Pool ID, ARN, domain, or secret.", TEXT_DOMAIN)}</Text>
    <Title order={3} mt="md">{__("Cognito group to Composer role mapping", TEXT_DOMAIN)}</Title>
    <Text>{__("Enter the exact Cognito group shown in the access token's cognito:groups claim. Reader permits inspection. Contributor adds governed drafts and proposals. Publisher adds human approval requests and governed media publication. Site Builder includes Contributor and Publisher permissions and adds governed configuration and site operations. The relay can request the additional OAuth scopes for drafts, proposals, and publication approval. The OAuth client's maximum role limits what it can use from those grants.", TEXT_DOMAIN)}</Text>
    <Title order={3} mt="md">{__("Custom roles", TEXT_DOMAIN)}</Title>
    <List type="ordered" withPadding spacing="xs">
      <List.Item>{__("Under Custom roles, start with an empty role or pick a built-in or saved role under Copy from. A copy is independent of its source. Choose the operations the person needs. Each entry shows the required Composer OAuth scope.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("In Cognito groups, assign the role to the exact group for the person or team. Anyone in additional mapped groups receives the grants of those groups as well when a custom role applies.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Set the OAuth client's maximum role. You can select the same custom role for a task-specific AI client. Ensure the allowed scopes and the access token include the scope beside each selected operation, then save.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Refresh the client's tool list after saving. Composer rechecks each call, so a cached tool cannot use a grant that has been removed. Reconnect when group membership or OAuth scopes change so the client receives a fresh token.", TEXT_DOMAIN)}</List.Item>
    </List>
    <Text>{__("For a designer, grant theme.install for operator-approved themes, static-publisher.read to find targets and watch jobs, and static-publisher.publish to start a job. Leave ai-kit.prompts.write unselected. Theme installation leaves the active theme in place. Composer content publication still follows its human approval workflow.", TEXT_DOMAIN)}</Text>
    <Text>{__("On a relay with theme management enabled, theme.export lets the agent download the active theme files. theme.candidate lets it upload and validate a ZIP update for that theme. Both require the Site Builder OAuth scope. The VM operator applies or rolls back the exact package with the local relay CLI. The active theme slug and WordPress Site Editor settings keep their existing associations.", TEXT_DOMAIN)}</Text>
    <Text>{__("Grant theme.apply explicitly on a supported relay to let the agent request approval of an exact ZIP or rollback. The same Cognito user signs in and approves the site, action and SHA-256 in the browser. The Site Builder scope and the VM operator’s one-time write authorization still apply.", TEXT_DOMAIN)}</Text>
    <Text>{__("Grant commerce.read with the Site Builder scope to let an agent inspect the connected site’s saved Commerce feature and Cognito group mappings. Use it to review entitlement setup before a sandbox access test.", TEXT_DOMAIN)}</Text>
    <Text>{__("The ai-kit.presentation.read, consent.read, and content-relations.read grants use the Site Builder scope. They allow inspection and preview where available.", TEXT_DOMAIN)}</Text>
    <Text>{__("For approval requests, grant commerce.propose, gatey.api.propose, ai-kit.presentation.propose, consent.propose or content-relations.propose to the required custom roles. Each request opens a WordPress administrator review for the exact change. Consent approval saves the draft for a separate publishing decision.", TEXT_DOMAIN)}</Text>
    <Text>{__("Grant flow.activation.propose to request workflow activation or deactivation. The workflow revision and the site deployment are checked again after the same Cognito user confirms in the browser.", TEXT_DOMAIN)}</Text>
    <Text size="sm">{__("Read controls inspection, write controls configuration changes, and publish or sync controls starting work. Grant each needed operation explicitly. Custom roles always require their listed OAuth scopes. Scope names belong to the selected MCP resource URI in Cognito; the Composer allowlist uses names such as composer.read and composer.site.build.", TEXT_DOMAIN)}</Text>
    <Title order={3} mt="md">{__("Connect a CIMD client through the WP Suite relay", TEXT_DOMAIN)}</Title>
    <Text>{__("Enable MCP relay OAuth (CIMD) in the Deployment Wizard and use the site MCP URL from the Console in your client. If the client uses a different OAuth metadata document, add its HTTPS URL under OAuth client metadata in the Wizard. The relay verifies the callback in that document. Your Cognito group, client role and scopes govern the available tools.", TEXT_DOMAIN)}</Text>
    <Title order={3} mt="md">{__("Manually register an OAuth App Client", TEXT_DOMAIN)}</Title>
    <List type="ordered" withPadding spacing="xs">
      <List.Item>{__("In the external AI client, start a User-Defined OAuth Client connection and copy its exact callback URL. Each connection can have a different callback URL.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("In the same Cognito User Pool shown by Composer, create a public App Client with no client secret. Enable the authorization-code grant and PKCE, and add the copied URL to Allowed callback URLs. Do not use an existing browser or application client when a dedicated agent client can be created.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Ensure the User Pool has a Cognito hosted domain. Its authorization endpoint is https://DOMAIN/oauth2/authorize and its token endpoint is https://DOMAIN/oauth2/token.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Copy the external client's exact MCP resource URI. For a WP Suite relay connection, copy the site MCP URL from the Console. Create a Cognito resource server with that exact identifier and the read, draft, propose, publish.request, and site.build scope names; allow openid and the resulting resource-bound scopes on the App Client.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Paste the exact same resource URI into Composer, then add the Cognito-generated App Client ID and the exact Cognito group name. Choose the group role and an equal or lower client maximum role, and keep Unknown clients set to Deny.", TEXT_DOMAIN)}</List.Item>
      <List.Item>{__("Save, confirm that Current protection is Protected or Protected required, and perform a read-only connection test before testing draft or proposal creation.", TEXT_DOMAIN)}</List.Item>
    </List>
    <Title order={3} mt="md">{__("Optional Composer scopes", TEXT_DOMAIN)}</Title>
    <Text>{__("Group mapping and the client ceiling remain mandatory. Scope enforcement adds a third boundary once the complete resource-bound flow is configured. Use the resource server and scopes for the selected connection. Enable the required read, draft, propose, publish.request, and site.build scopes on the App Client. Composer advertises the resource-bound scopes and validates them together with the token audience.", TEXT_DOMAIN)}</Text>
    <Text>{__("The Composer client allowlist continues to use the canonical policy names composer.read, composer.draft, composer.propose, composer.publish.request, and composer.site.build. Do not request the legacy composer/read-style scopes for a different resource: Cognito rejects custom scopes that belong to a different resource-server identifier.", TEXT_DOMAIN)}</Text>
    <Text>{__("Use token scopes preserves the legacy empty allowlist behavior. Choose Limit to selected scopes to require a nonempty allowlist, or Disable this client to deny access even when scope enforcement is off. Unknown clients can be limited to Reader only on the direct WordPress endpoint. The relay always requires a listed client.", TEXT_DOMAIN)}</Text>
    <Title order={3} mt="md">{__("External client field mapping", TEXT_DOMAIN)}</Title>
    <List withPadding spacing="xs">
	  <List.Item><strong>{__("Automatic OAuth discovery:", TEXT_DOMAIN)}</strong> {__("the protected Composer HTTP endpoint returns a 401 challenge. Composer then exposes protected-resource and authorization-server metadata, including explicit PKCE S256 support, authorization-code and refresh-token grants, and the resolved Cognito authorization and token endpoints.", TEXT_DOMAIN)}</List.Item>
      <List.Item><strong>{__("Registration method:", TEXT_DOMAIN)}</strong> {__("User-Defined OAuth Client.", TEXT_DOMAIN)}</List.Item>
      <List.Item><strong>{__("OAuth Client ID:", TEXT_DOMAIN)}</strong> {__("the Cognito App Client ID also allowlisted in Composer.", TEXT_DOMAIN)}</List.Item>
      <List.Item><strong>{__("OAuth Client Secret:", TEXT_DOMAIN)}</strong> {__("empty for the public PKCE client.", TEXT_DOMAIN)}</List.Item>
      <List.Item><strong>{__("Token endpoint auth method:", TEXT_DOMAIN)}</strong> <Code>none</Code>.</List.Item>
      <List.Item><strong>{__("Default scopes:", TEXT_DOMAIN)}</strong> <Code>openid</Code>{__(" plus the exact resource-bound scopes advertised by Composer when scope enforcement is enabled. Add email or profile only when the client needs user information.", TEXT_DOMAIN)}</List.Item>
    </List>
	<Text size="sm">{__("If setup fails after the Cognito Hosted UI returns to the AI client, open Audit & portability and inspect the latest mcp-access-denied event. bearer_present=false means the client did not deliver an access token to Composer. A true value with an error_code identifies the safe validation stage that rejected it. Composer records neither the bearer token nor the authorization code.", TEXT_DOMAIN)}</Text>
  </>;
}
