import { Alert, Badge, Button, Stack, Tabs, Text, Title } from "@mantine/core";
import { getWpSuite, TEXT_DOMAIN } from "@smart-cloud/wpsuite-core";
import { IconHelp } from "@tabler/icons-react";
import { __, sprintf } from "@wordpress/i18n";
import { useEffect, useState } from "react";
import { DocSidebar } from "../settings-doc-sidebar";
import { useMcpSitePlan } from "./site-plan";
import { AdminAccessEditor } from "./AdminAccessEditor";
import { ADMIN_MCP_HELP_ID } from "./AdminAccessHelp";
import KnowledgeAudiences from "./KnowledgeAudiences";
import { AnswersAccess } from "./AnswersAccess";

type Channel = "admin" | "public" | "protected" | "audiences";
const sections = ["admin", "public", "protected", "audiences"] as const;
function selectedChannel(): Channel {
  switch (window.location.hash) {
    case "#knowledge-audiences": return "audiences";
    case "#public-mcp-access": return "public";
    case "#protected-mcp-access": return "protected";
    case "#admin-mcp-access": return "admin";
    default: return window.smartcloudMcpEditors?.missingProducts?.["ai-editing"] &&
      window.smartcloudMcpEditors.answersAvailable ? "public" : "admin";
  }
}

function missingPlugin(channel: Channel) {
  const editors = window.smartcloudMcpEditors;
  const missing = editors?.missingProducts;
  if (channel === "admin") return missing?.["ai-editing"];
  if (missing?.answers) return missing.answers;
  if (channel === "audiences") {
    if (editors?.commerceActive === false) return {
      product: "Commerce", message: __("Activate Commerce to manage subscription rules. Public and signed-in knowledge access are available with AI Kit alone.", TEXT_DOMAIN),
      action: null,
    };
    return missing?.["login-access"];
  }
}

function ChannelEditor({ channel, active, paid = false }: { channel: Channel; active: boolean; paid?: boolean }) {
  const editors = window.smartcloudMcpEditors;
  const suite = getWpSuite();
  const links = (suite as (typeof suite & { mcpAccessLinks?: Partial<Record<Channel, string>> }))?.mcpAccessLinks;
  const missing = missingPlugin(channel);
  if (missing) return <Alert color="yellow" title={missing.product}>
    <Stack align="flex-start" gap="xs">
      {"state" in missing && missing.state === "not_installed" && <Text size="sm">{sprintf(__("%s is not installed on this site.", TEXT_DOMAIN), missing.product)}</Text>}
      <Text size="sm">{missing.message}</Text>
      {missing.action && <Button component="a" variant="light" size="xs" href={missing.action.url}>{missing.action.label}</Button>}
    </Stack>
  </Alert>;
  const legacy = channel === "admin" ? editors?.adminEndpoint == null : editors?.answersAvailable == null;
  const legacyLink = links?.[channel === "audiences" ? "protected" : channel];
  if (legacy && legacyLink) {
    return <Button component="a" href={legacyLink} variant="light">{__("Open installed plugin settings", TEXT_DOMAIN)}</Button>;
  }
  if (channel === "admin") {
    return editors?.adminEndpoint ? <AdminAccessEditor endpoint={editors.adminEndpoint} /> :
      <Alert>{editors?.adminEndpoint === "" ? __("Your WordPress role needs permission to edit Composer configuration.", TEXT_DOMAIN) :
        __("Activate an Agent Composer version that supports MCP access settings.", TEXT_DOMAIN)}</Alert>;
  }
  if (!editors?.answersAvailable || !window.smartcloudAnswersMcpAdapter) {
    return <Alert>{__("Install or update the AI Kit build with Knowledge Base administration to manage this channel.", TEXT_DOMAIN)}</Alert>;
  }
  const site = suite?.siteSettings;
  const workspace = site?.workspaceId || site?.accountId;
  if (!workspace || !site?.siteId) return <Alert>{__("Connect this site to a WP Suite workspace to manage Answers access.", TEXT_DOMAIN)}</Alert>;
  const binding = JSON.stringify([workspace, site.siteId, window.smartcloudAnswersMcpAdapter.context()]);
  if (channel === "audiences" && !window.smartcloudAnswersMcpAdapter.commerce) return <Alert>
    {__("Update AI Kit to edit shared knowledge audiences in the Hub.", TEXT_DOMAIN)}
  </Alert>;
  if (channel === "audiences") return <Stack>
    <Text size="sm">{__("These rules apply across the chatbot, DocSearch and external knowledge access. Choose the default audience and exceptions for specific articles or taxonomy terms.", TEXT_DOMAIN)}</Text>
    <KnowledgeAudiences key={binding} accountId={workspace} siteId={site.siteId} active={active} />
  </Stack>;
  return <AnswersAccess key={binding}
    accountId={workspace} siteId={site.siteId} anonymous={channel === "public"} active={active} paid={paid} />;
}

// Keep a visited form mounted so switching tabs preserves local edits. Only the visible channel starts queries.
function ChannelPanel({ channel, active, paid }: { channel: Channel; active: boolean; paid: boolean }) {
  const [visited, setVisited] = useState(active);
  useEffect(() => { if (active) setVisited(true); }, [active]);
  return active || visited ? <ChannelEditor channel={channel} active={active} paid={paid} /> : null;
}

export default function McpAccessSettings({ active = true, adminOnly = false, openDocumentation }: {
  active?: boolean;
  adminOnly?: boolean;
  openDocumentation?: (sectionId: string) => void;
}) {
  const [channel, setChannel] = useState<Channel>(selectedChannel);
  const [adminHelpOpened, setAdminHelpOpened] = useState(false);
  useEffect(() => {
    const sync = () => setChannel(selectedChannel());
    window.addEventListener("popstate", sync);
    window.addEventListener("hashchange", sync);
    return () => { window.removeEventListener("popstate", sync); window.removeEventListener("hashchange", sync); };
  }, []);
  const showPlan = active && !adminOnly && channel !== "audiences" && !missingPlugin(channel);
  const plan = useMcpSitePlan(showPlan);
  const paid = !plan.isError && (plan.data === "PRO" || plan.data === "AGENCY");
  const connection = getWpSuite()?.siteSettings;
  const labels = {
    audiences: __("Shared knowledge audiences", TEXT_DOMAIN),
    admin: __("Staff · Admin MCP", TEXT_DOMAIN),
    public: __("Public · No sign-in", TEXT_DOMAIN),
    protected: __("Protected · Signed in", TEXT_DOMAIN),
  };
  if (adminOnly) return <Stack p="md" maw={1280}>
    <Title order={1}>{labels.admin}</Title>
    <AdminChannelIntro openHelp={() => setAdminHelpOpened(true)} />
    <ChannelEditor channel="admin" active />
    <DocSidebar opened={adminHelpOpened} close={() => setAdminHelpOpened(false)} scrollToId={ADMIN_MCP_HELP_ID} adminMcpOnly />
  </Stack>;
  return <Tabs value={channel} keepMounted onChange={value => {
    if (value !== "admin" && value !== "public" && value !== "protected" && value !== "audiences") return;
    const url = new URL(window.location.href);
    url.hash = value === "audiences" ? "knowledge-audiences" : value + "-mcp-access";
    window.history.replaceState(window.history.state, "", url);
    setChannel(value);
  }}>
    <Tabs.List mb="md">{sections.map(key => {
      const missing = missingPlugin(key);
      return <Tabs.Tab key={key} value={key} rightSection={missing &&
        <Badge size="xs" color="gray" variant="light">{sprintf(__("Requires %s", TEXT_DOMAIN), missing.product)}</Badge>}>{labels[key]}</Tabs.Tab>;
    })}</Tabs.List>
    {showPlan && <Alert mb="md" color={paid ? "blue" : "yellow"} title={__("WP Suite site subscription", TEXT_DOMAIN)}>
      <Stack align="flex-start" gap="xs">
        <Text size="sm">{channel === "admin"
          ? __("The hosted WP Suite relay requires an active PRO or AGENCY site plan. WordPress permissions govern access to this editor.", TEXT_DOMAIN)
          : __("An active PRO or AGENCY site plan enables Public and Protected MCP configuration here. Visitors only need a Commerce membership for content you assign to members.", TEXT_DOMAIN)}</Text>
        <Text size="sm" fw={600}>{plan.isFetching ? __("Checking the site plan…", TEXT_DOMAIN) :
          !connection?.siteKey || !connection.siteId ? __("Connect the site in the Hub to verify its plan.", TEXT_DOMAIN) :
          plan.isError || !plan.data ? __("The site plan could not be verified.", TEXT_DOMAIN) :
          sprintf(__("Site plan: %s", TEXT_DOMAIN), plan.data)}</Text>
        {connection?.siteId && connection.siteKey && <Button variant="subtle" size="compact-xs" loading={plan.isFetching}
          onClick={() => void plan.refetch()}>{__("Check site plan again", TEXT_DOMAIN)}</Button>}
      </Stack>
    </Alert>}
    {sections.map(key => <Tabs.Panel key={key} value={key}>
      {key === "admin" && <AdminChannelIntro openHelp={() => openDocumentation?.(ADMIN_MCP_HELP_ID)} />}
      <ChannelPanel channel={key} active={active && key === channel} paid={paid} />
    </Tabs.Panel>)}
  </Tabs>;
}

function AdminChannelIntro({ openHelp }: { openHelp: () => void }) {
  return <Stack align="flex-start" gap="xs" mb="md">
    <Text>{__("Choose which staff and OAuth clients can use WordPress tools through the site relay.", TEXT_DOMAIN)}</Text>
    <Button variant="subtle" size="compact-sm" leftSection={<IconHelp size={16} />} onClick={openHelp}>
      {__("How Admin MCP permissions work", TEXT_DOMAIN)}
    </Button>
  </Stack>;
}
