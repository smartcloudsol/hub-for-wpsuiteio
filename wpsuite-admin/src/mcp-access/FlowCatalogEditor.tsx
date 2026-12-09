import { Alert, Button, Group, Paper, Stack, Switch, Text } from "@mantine/core";
import { __, _n, sprintf } from "@wordpress/i18n";
import { TEXT_DOMAIN } from "@smart-cloud/wpsuite-core";
import { useState } from "react";
import { answersAdapter } from "./answers-adapter";

const kinds = ["process-map", "workflow", "template", "webhook"] as const;
type Kind = typeof kinds[number];
type Entry = { kind: Kind; title: string; description: string };
export type FlowCatalog = { categories: Kind[]; entries: Entry[] };
const labels = {
  "process-map": __("Process maps", TEXT_DOMAIN),
  workflow: __("Workflows", TEXT_DOMAIN),
  template: __("Email templates", TEXT_DOMAIN),
  webhook: __("Webhooks", TEXT_DOMAIN),
};

declare global {
  interface Window {
    smartcloudFlowCatalogAdapter?: {
      list(kind: Kind, accountId: string, siteId: string): Promise<Entry[]>;
    };
  }
}

export function FlowCatalogEditor({ value, accountId, siteId, context, active, locked, onChange, onLoading }: {
  value?: FlowCatalog; accountId: string; siteId: string; context: string; active: boolean; locked: boolean;
  onChange: (value: FlowCatalog) => void; onLoading: (loading: boolean) => void;
}) {
  const provider = window.smartcloudFlowCatalogAdapter;
  const catalog = value ?? { categories: [], entries: [] };
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  if (!provider && !value) return null;

  async function load(categories: Kind[], refresh: Kind[]) {
    if (!provider || !active) return;
    setLoading(true);
    onLoading(true);
    setError(undefined);
    try {
      const updated = await Promise.all(refresh.map(kind => provider.list(kind, accountId, siteId)));
      if (context !== answersAdapter().context()) throw new Error("Backend profile changed");
      const entries = [...catalog.entries.filter(entry => categories.includes(entry.kind) && !refresh.includes(entry.kind)), ...updated.flat()];
      if (entries.length > 300 || new TextEncoder().encode(JSON.stringify({ categories, entries })).length > 245_760) {
        throw new Error("FLOW_CATALOG_TOO_LARGE");
      }
      onChange({ categories, entries });
    } catch (reason) {
      setError(reason instanceof Error && reason.message === "FLOW_CATALOG_TOO_LARGE"
        ? __("The selected Flow categories exceed the catalog size limit.", TEXT_DOMAIN)
        : __("Could not load items from the selected Flow backend.", TEXT_DOMAIN));
    } finally {
      setLoading(false);
      onLoading(false);
    }
  }

  function toggle(kind: Kind, enabled: boolean) {
    if (enabled) {
      void load(kinds.filter(item => item === kind || catalog.categories.includes(item)), [kind]);
    } else {
      setError(undefined);
      onChange({ categories: catalog.categories.filter(item => item !== kind),
        entries: catalog.entries.filter(entry => entry.kind !== kind) });
    }
  }

  return <Paper p="sm" withBorder>
    <Stack gap="sm">
      <Text size="sm" fw={600}>{__("Public Flow catalog", TEXT_DOMAIN)}</Text>
      <Text size="sm" c="dimmed">{__("Share the titles and descriptions of all items in each selected category. Changes in Flow appear after you refresh the catalog and save Answers access.", TEXT_DOMAIN)}</Text>
      {kinds.map(kind => {
        const enabled = catalog.categories.includes(kind);
        const count = catalog.entries.filter(entry => entry.kind === kind).length;
        return <Switch key={kind} label={labels[kind]} aria-label={labels[kind]} checked={enabled}
          description={enabled ? sprintf(_n("%d catalog item", "%d catalog items", count, TEXT_DOMAIN), count) : undefined}
          disabled={locked || loading || (!enabled && !provider)}
          onChange={event => toggle(kind, event.currentTarget.checked)} />;
      })}
      {!provider && <Alert color="blue">{__("Activate an updated Flow plugin to refresh the public catalog.", TEXT_DOMAIN)}</Alert>}
      {error && <Alert color="red">{error}</Alert>}
      {provider && catalog.categories.length > 0 && <Group>
        <Button size="xs" variant="light" disabled={locked} loading={loading}
          onClick={() => void load(catalog.categories, catalog.categories)}>{__("Refresh catalog", TEXT_DOMAIN)}</Button>
      </Group>}
      {catalog.entries.length > 0 && <details>
        <Text component="summary" size="sm">{__("Preview catalog", TEXT_DOMAIN)}</Text>
        <Stack gap="xs" mt="xs">
          {catalog.entries.map((entry, index) => <Stack key={index} gap={0}>
            <Text size="sm" fw={600}>{labels[entry.kind]} · {entry.title}</Text>
            {entry.description && <Text size="xs" c="dimmed">{entry.description}</Text>}
          </Stack>)}
        </Stack>
      </details>}
    </Stack>
  </Paper>;
}
