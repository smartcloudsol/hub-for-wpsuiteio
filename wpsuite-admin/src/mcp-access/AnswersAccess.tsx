import { Alert, Badge, Button, Checkbox, CopyButton, Group, Loader, Paper, Stack, Switch, Text, TextInput } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { __ } from "@wordpress/i18n";
import { TEXT_DOMAIN } from "@smart-cloud/wpsuite-core";
import { useState } from "react";
import { answersAdapter, type AnswersToolGrant } from "./answers-adapter";
import { AnswersToolPicker } from "./ExternalAnswersPickers";
import { FlowCatalogEditor, type FlowCatalog } from "./FlowCatalogEditor";

type Policy = {
  enabled: boolean;
  audience?: "public-content" | "commerce-members";
  operations: string[];
  sources?: Record<string, number>;
  tools?: string[];
  subjects?: string[];
  knowledgeAccess?: "shared";
  toolAccess?: Record<string, AnswersToolGrant>;
  structuredFields?: Record<string, string[]>;
  flowCatalog?: FlowCatalog;
};
type Binding = { workspaceId: string; siteId: string; profile: string; environment: string };
type AccessSetup = { configured: false; setupRequired: true; supportsStructuredFields?: boolean; supportsSharedKnowledge?: boolean; supportsFlowCatalog?: boolean; resource: string; environment: string; eTag: string; policy: Policy;
  clientId?: string; managedOAuth?: boolean };
type ConfiguredAccess = {
  configured: true;
  supportsStructuredFields?: boolean;
  supportsSharedKnowledge?: boolean;
  supportsFlowCatalog?: boolean;
  resource: string;
  clientId?: string;
  cimdMetadataUrls?: string[];
  managedOAuth?: boolean;
  commerceReady: boolean;
  eTag: string;
  binding: Binding;
  policy: Policy;
};
type Access = { configured: false; setupRequired?: false } | AccessSetup | ConfiguredAccess;
type Site = { accountId: string; siteId: string };
const endpoint = (anonymous: boolean) => anonymous ? "/kb/external-answers/public" : "/kb/external-answers";
const metadata = "answers.metadata.read";
const retrieve = "answers.knowledge.retrieve";
const ask = "answers.knowledge.ask";
const discoverTools = "answers.tools.read";
const invokeTools = "answers.tools.invoke";

function sharedDraft(policy: Policy, anonymous: boolean): Policy {
  if (policy.knowledgeAccess === "shared") return policy;
  const toolAccess: Record<string, AnswersToolGrant> = {};
  if (policy.operations.includes(discoverTools)) {
    for (const id of policy.tools ?? []) toolAccess[id] = policy.operations.includes(invokeTools) ? "invoke" : "read";
  }
  return {
    enabled: false,
    knowledgeAccess: "shared",
    operations: [metadata, retrieve, ...(!anonymous && policy.operations.includes(ask) ? [ask] : [])],
    toolAccess,
    structuredFields: policy.structuredFields ?? {},
    ...(!anonymous && { audience: "commerce-members" as const }),
  };
}

function withToolOperations(policy: Policy): Policy {
  const grants = Object.values(policy.toolAccess ?? {});
  return {
    ...policy,
    operations: [
      ...policy.operations.filter(op => op !== discoverTools && op !== invokeTools),
      ...(grants.length ? [discoverTools] : []),
      ...(grants.includes("invoke") ? [invokeTools] : []),
    ],
  };
}

function accessErrorMessage(error: unknown, fallback: string): string {
  const reason = answersAdapter().classifyError(error);
  if (reason === "forbidden") {
    return __("The AI Kit backend denied this request (403). Verify that your backend sign-in has the required administrator access.", TEXT_DOMAIN);
  }
  if (reason === "sign_in") return __("Sign in to the AI Kit backend again, then retry.", TEXT_DOMAIN);
  return error instanceof Error && error.message && error.message !== "Unknown error" ? error.message : fallback;
}

function checkBinding(access: Access, accountId: string, siteId: string): void {
  if (access.configured && (access.binding.workspaceId !== accountId || access.binding.siteId !== siteId)) {
    throw new Error(__("This Answers policy belongs to a different workspace or site.", TEXT_DOMAIN));
  }
}

export function AnswersAccess({ accountId, siteId, anonymous, active, paid }: Site & { anonymous: boolean; active: boolean; paid: boolean }) {
  const context = answersAdapter().context();
  const queryClient = useQueryClient();
  const [reloadCount, setReloadCount] = useState(0);
  const queryKey = ["external-answers-access", context, accountId, siteId, anonymous];
  const access = useQuery({
    queryKey,
    enabled: active,
    retry: false,
    staleTime: Infinity,
    queryFn: async () => {
      const state = await answersAdapter().request<Access>(endpoint(anonymous), "GET");
      if (context !== answersAdapter().context()) throw new Error(__("The backend profile changed. Open Answers access again.", TEXT_DOMAIN));
      checkBinding(state, accountId, siteId);
      return state;
    },
  });
  const state = access.data;

  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">{anonymous
        ? __("Choose what external AI clients can access without signing in.", TEXT_DOMAIN)
        : __("Choose what external AI clients can access after signing in.", TEXT_DOMAIN)}</Text>
      {access.isLoading && <Group role="status"><Loader size="sm" /><Text size="sm">{__("Loading saved settings…", TEXT_DOMAIN)}</Text></Group>}
      {access.isError && <Alert color="red">
        {accessErrorMessage(access.error, __("Could not load Answers access.", TEXT_DOMAIN))}
        {!state && <Button display="block" mt="xs" size="xs" variant="light" onClick={() => void access.refetch()} loading={access.isFetching}>
          {__("Retry", TEXT_DOMAIN)}
        </Button>}
      </Alert>}
      {state && (state.configured || state.setupRequired) && (
        <AnswersPolicyEditor key={JSON.stringify([context, reloadCount])} access={state} accountId={accountId} siteId={siteId}
          anonymous={anonymous} active={active} paid={paid} context={context} onSaved={result => queryClient.setQueryData(queryKey, result)}
          onReload={async () => { if ((await access.refetch()).isSuccess) setReloadCount(n => n + 1); }} reloading={access.isFetching} />
      )}
      {state?.configured === false && !state.setupRequired && <Alert>
        {anonymous
          ? __("Update the AI Kit backend to initialize Public Answers access.", TEXT_DOMAIN)
          : __("This backend has not provisioned External Answers OAuth. Update Cloud Deployment and check that AI Kit uses a custom API domain and the deployment manages Cognito sign-in.", TEXT_DOMAIN)}
        <Button display="block" mt="xs" size="xs" variant="light" onClick={() => void access.refetch()} loading={access.isFetching}>
          {__("Check again", TEXT_DOMAIN)}
        </Button>
      </Alert>}
    </Stack>
  );
}

function AnswersPolicyEditor({ access: initial, accountId, siteId, anonymous, active, paid, context, onSaved, onReload, reloading }: Site & {
  access: ConfiguredAccess | AccessSetup;
  anonymous: boolean;
  active: boolean;
  paid: boolean;
  context: string;
  onSaved: (result: ConfiguredAccess) => void;
  onReload: () => void;
  reloading: boolean;
}) {
  const access = initial;
  const modern = access.supportsSharedKnowledge === true;
  const legacy = access.configured && access.policy.knowledgeAccess !== "shared";
  const [migrate, setMigrate] = useState(false);
  const [draft, setDraft] = useState(() => sharedDraft(initial.policy, anonymous));
  const [busy, setBusy] = useState(false);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; message: string }>();
  const editable = modern && (!legacy || migrate);
  const locked = busy || reloading || !paid;
  const changed = editable && JSON.stringify(withToolOperations(draft)) !== JSON.stringify(access.policy);
  const canEnable = anonymous || (access.configured && access.commerceReady);
  const operations = [
    { value: metadata, label: __("Read knowledge metadata", TEXT_DOMAIN) },
    { value: retrieve, label: __("Retrieve excerpts and citations", TEXT_DOMAIN) },
    ...(!anonymous ? [{ value: ask, label: __("Generate sourced answers", TEXT_DOMAIN) }] : []),
  ];

  function update(policy: Policy) {
    setStatus(undefined);
    setDraft(policy);
  }

  function toggleOperation(value: string, checked: boolean) {
    const next = new Set(draft.operations);
    if (checked) next.add(value);
    else {
      next.delete(value);
      if (value === retrieve) next.delete(ask);
    }
    update({ ...draft, operations: [...next] });
  }

  async function save(disableOnly = false) {
    if (!paid && !(disableOnly && access.configured && access.policy.enabled)) return;
    setBusy(true);
    setStatus(undefined);
    try {
      if (context !== answersAdapter().context()) throw new Error(__("The backend profile changed. Reload Answers access.", TEXT_DOMAIN));
      const proposed = disableOnly ? { ...access.policy, enabled: false } : withToolOperations(draft);
      if (!proposed.operations.length) {
        throw new Error(__("Choose at least one operation. Use the switch to turn off access.", TEXT_DOMAIN));
      }
      const origin = access.configured ? null : await answersAdapter().publicOrigin();
      if (!access.configured && !origin) {
        throw new Error(__("Set a public HTTPS address in the Knowledge Base URL settings before saving.", TEXT_DOMAIN));
      }
      if (context !== answersAdapter().context()) throw new Error(__("The backend profile changed. Reload Answers access.", TEXT_DOMAIN));
      const result = await answersAdapter().request<ConfiguredAccess>(endpoint(anonymous), "PUT", {
        expectedETag: access.eTag,
        expectedBinding: access.configured ? access.binding : { workspaceId: accountId, siteId, profile: "default", environment: access.environment },
        ...(!access.configured && { origins: [origin] }),
        policy: proposed,
      });
      checkBinding(result, accountId, siteId);
      if (context !== answersAdapter().context()) throw new Error(__("The backend profile changed. Reload Answers access.", TEXT_DOMAIN));
      onSaved(result);
      setDraft(sharedDraft(result.policy, anonymous));
      setMigrate(false);
      setStatus({ ok: true, message: __("Answers access saved.", TEXT_DOMAIN) });
    } catch (error) {
      setStatus({ ok: false, message: accessErrorMessage(error, __("Could not save Answers access.", TEXT_DOMAIN)) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap="md">
      {!paid && <Alert color="yellow">
        <Text size="sm">{__("Settings are read-only until the Hub verifies a PRO or AGENCY site plan.", TEXT_DOMAIN)}</Text>
        {access.configured && access.policy.enabled && <Button size="xs" variant="light" mt="xs" color="red" disabled={busy || reloading}
          onClick={() => void save(true)}>{__("Turn off this channel", TEXT_DOMAIN)}</Button>}
      </Alert>}
      <Paper withBorder p="sm">
        <Stack gap="sm">
          <Group justify="space-between">
            <Switch label={anonymous ? __("Enable Public MCP", TEXT_DOMAIN) : __("Enable Protected MCP", TEXT_DOMAIN)} checked={editable ? draft.enabled : access.policy.enabled}
              onChange={event => update({ ...draft, enabled: event.currentTarget.checked })} disabled={locked || !editable || (!canEnable && !draft.enabled)} />
            <Badge variant="light" color={access.policy.enabled ? "green" : "gray"}>
              {access.policy.enabled ? __("Live", TEXT_DOMAIN) : __("Off", TEXT_DOMAIN)}
            </Badge>
          </Group>
          {changed && <Text size="xs" c="dimmed">{__("Changes take effect when you save.", TEXT_DOMAIN)}</Text>}
          <TextInput label={__("Answers MCP URL", TEXT_DOMAIN)} value={access.resource} readOnly rightSectionWidth={80}
            rightSection={<CopyButton value={access.resource}>{({ copied, copy }) =>
              <Button variant="subtle" size="compact-xs" onClick={copy}>{copied ? __("Copied", TEXT_DOMAIN) : __("Copy", TEXT_DOMAIN)}</Button>
            }</CopyButton>} />
        </Stack>
      </Paper>
      {!modern && <Alert color="blue">
        {__("Update the AI Kit backend to manage this channel with shared knowledge audiences.", TEXT_DOMAIN)}
      </Alert>}
      {legacy && !migrate && modern && <Alert color="blue">
        <Text size="sm">{__("This channel uses individually approved sources. Switching to shared audiences lets you share all eligible knowledge. Review the settings and use the switch to enable the channel.", TEXT_DOMAIN)}</Text>
        <Button size="xs" variant="light" mt="xs" disabled={locked} onClick={() => setMigrate(true)}>
          {__("Use shared knowledge audiences", TEXT_DOMAIN)}
        </Button>
      </Alert>}
      {paid && !editable && access.policy.enabled && <Button size="xs" variant="light" color="red" disabled={busy || reloading}
        onClick={() => void save(true)}>{__("Turn off this channel", TEXT_DOMAIN)}</Button>}
      {editable && <>
        <Text size="sm">{anonymous
          ? __("Public MCP shares eligible knowledge available to anonymous visitors in Answers search. Shared knowledge audiences govern which content is public.", TEXT_DOMAIN)
          : __("Protected MCP checks the signed-in visitor’s active Commerce subscription. Shared knowledge audiences govern which knowledge their membership can access.", TEXT_DOMAIN)}</Text>
        {!anonymous && !canEnable && <Alert color="blue">
          {access.configured
            ? __("Configure Commerce and Shared knowledge audiences before enabling Protected MCP.", TEXT_DOMAIN)
            : __("Save the initial settings to connect this channel. Protected MCP can be enabled once Commerce checks are available.", TEXT_DOMAIN)}
        </Alert>}
        <Stack gap="xs">
          <Text fw={600} size="sm">{__("Knowledge access", TEXT_DOMAIN)}</Text>
          {operations.map(({ value, label }) => <Checkbox key={value} label={label} checked={draft.operations.includes(value)}
            disabled={locked || (value === ask && !draft.operations.includes(retrieve))}
            onChange={event => toggleOperation(value, event.currentTarget.checked)} />)}
        </Stack>
        <AnswersToolPicker active={active && paid} context={context} accountId={accountId} siteId={siteId}
          supportsStructuredFields={access.supportsStructuredFields === true}
          fields={draft.structuredFields} onFieldsChange={structuredFields => update({ ...draft, structuredFields })}
          grants={draft.toolAccess ?? {}} locked={locked} onChange={toolAccess => update({ ...draft, toolAccess })} />
        {anonymous && access.supportsFlowCatalog && <FlowCatalogEditor value={draft.flowCatalog}
          active={active && paid} context={context} accountId={accountId} siteId={siteId}
          locked={locked} onLoading={setCatalogLoading} onChange={flowCatalog => {
            setStatus(undefined);
            setDraft(policy => ({ ...policy, flowCatalog }));
          }} />}
      </>}
      {!anonymous && <>
        {access.clientId && <details>
          <Text component="summary" size="sm">{__("OAuth client details", TEXT_DOMAIN)}</Text>
          <TextInput mt="xs" label={__("Cognito app client ID", TEXT_DOMAIN)} value={access.clientId} readOnly rightSectionWidth={80}
            rightSection={<CopyButton value={access.clientId}>{({ copied, copy }) =>
              <Button variant="subtle" size="compact-xs" onClick={copy}>{copied ? __("Copied", TEXT_DOMAIN) : __("Copy", TEXT_DOMAIN)}</Button>
            }</CopyButton>} />
          {access.managedOAuth && <Text c="dimmed" size="xs" mt="xs">
            {__("Use the client ID with a pre-registered OAuth client, authorization code with PKCE, and the callback registered for this deployment.", TEXT_DOMAIN)}
          </Text>}
          {access.configured && access.cimdMetadataUrls?.map(url => <Text key={url} size="xs" style={{ overflowWrap: "anywhere" }}>{url}</Text>)}
        </details>}
      </>}
      <Text size="xs" c="dimmed">{access.configured ? `${access.binding.environment} · ${access.binding.profile}` : access.environment}</Text>
      {status && <Alert color={status.ok ? "green" : "red"}>{status.message}</Alert>}
      <Group>
        <Button onClick={() => void save()} loading={busy} disabled={locked || catalogLoading || !changed}>
          {__("Save Answers access", TEXT_DOMAIN)}
        </Button>
        <Button onClick={onReload} loading={reloading} disabled={busy || catalogLoading} variant="subtle">
          {changed ? __("Discard changes and reload", TEXT_DOMAIN) : __("Reload saved settings", TEXT_DOMAIN)}
        </Button>
      </Group>
    </Stack>
  );
}
