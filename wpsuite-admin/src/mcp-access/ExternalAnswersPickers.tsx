import { Alert, Badge, Button, Checkbox, Group, Loader, Paper, Select, Stack, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { __, sprintf } from "@wordpress/i18n";
import { TEXT_DOMAIN } from "@smart-cloud/wpsuite-core";
import { answersAdapter, type AnswersToolGrant } from "./answers-adapter";

const querySettings = { staleTime: 30_000, retry: false } as const;

export function AnswersToolPicker({ active, context, accountId, siteId, grants, locked, onChange, supportsStructuredFields, fields, onFieldsChange }: {
  active: boolean; context: string; accountId: string; siteId: string; grants: Record<string, AnswersToolGrant>; locked: boolean;
  onChange: (tools: Record<string, AnswersToolGrant>) => void;
  supportsStructuredFields: boolean; fields?: Record<string, string[]>; onFieldsChange: (next: Record<string, string[]>) => void;
}) {
  const catalogue = useQuery({
    ...querySettings, queryKey: ["external-answers-tools", context, accountId, siteId], enabled: active,
    queryFn: async () => {
      return answersAdapter().tools(accountId, siteId, context);
    },
  });
  const choices = catalogue.data?.tools ?? [];
  const choicesByType = catalogue.data?.choicesByType ?? {};
  const selected = Object.keys(grants);
  function setGrant(id: string, value: string | null) {
    const next = { ...grants };
    if (value === "read" || value === "invoke") next[id] = value;
    else delete next[id];
    onChange(next);
  }
  const types = Array.from(new Set([...Object.keys(choicesByType), ...Object.keys(fields ?? {})])).sort();


  return (
    <Paper withBorder p="sm">
      <Stack gap="sm">
        <Group justify="space-between">
          <Text size="sm" fw={600}>{__("Approved tools", TEXT_DOMAIN)}</Text>
          <Badge variant="light">{sprintf(__("%d allowed", TEXT_DOMAIN), selected.length)}</Badge>
        </Group>
        <Text size="sm" c="dimmed">{__("List only shares the tool description and input fields. List and run also lets clients query data through tools verified as read-only.", TEXT_DOMAIN)}</Text>
        {catalogue.isLoading && <Group role="status"><Loader size="xs" /><Text size="xs">{__("Loading tools…", TEXT_DOMAIN)}</Text></Group>}
        {catalogue.isError && <Alert color="red">
          {__("Could not load the conversation profile tools.", TEXT_DOMAIN)}
          <Button size="compact-xs" variant="subtle" onClick={() => void catalogue.refetch()}>{__("Retry", TEXT_DOMAIN)}</Button>
        </Alert>}
        {catalogue.isSuccess && choices.length === 0 && <Text size="sm" c="dimmed">{__("No eligible tools are configured for this backend.", TEXT_DOMAIN)}</Text>}
        {choices.map(tool => (
          <Select key={tool.id} label={tool.label} description={tool.description || undefined}
            value={grants[tool.id] ?? "none"} allowDeselect={false} disabled={locked}
            data={[
              { value: "none", label: __("No access", TEXT_DOMAIN) },
              { value: "read", label: __("List only", TEXT_DOMAIN) },
              ...(tool.readOnly ? [{ value: "invoke", label: __("List and run", TEXT_DOMAIN) }] : []),
            ]}
            onChange={value => setGrant(tool.id, value)} />
        ))}
        {selected.filter(id => !choices.some(tool => tool.id === id)).map(id => (
          <Group key={id} justify="space-between">
            <Text size="sm">{id} {catalogue.isSuccess && <Badge color="gray" variant="light">{__("Unavailable", TEXT_DOMAIN)}</Badge>}</Text>
            <Button size="compact-xs" variant="subtle" disabled={locked} onClick={() => setGrant(id, "none")}
              aria-label={sprintf(__("Remove %s", TEXT_DOMAIN), id)}>{__("Remove", TEXT_DOMAIN)}</Button>
          </Group>
        ))}
        {supportsStructuredFields && selected.some(id => id.startsWith("structured-content:") && grants[id] === "invoke") && (
          <Stack gap="xs">
            <Text size="sm" fw={600}>{__("Structured fields for this audience", TEXT_DOMAIN)}</Text>
            {fields === undefined ? (
              <>
                <Text size="sm">{__("This channel follows the field selection in the conversation profile, including future additions.", TEXT_DOMAIN)}</Text>
                <Button variant="light" size="xs" disabled={locked || !catalogue.isSuccess}
                  onClick={() => onFieldsChange({})}>{__("Choose fields for this channel", TEXT_DOMAIN)}</Button>
              </>
            ) : <>
              <Text size="sm">{__("Tools can return the checked fields of sources available to this audience. Selecting no fields hides all structured records. An object field includes its nested values.", TEXT_DOMAIN)}</Text>
              {types.map(type => {
                const available = choicesByType[type] ?? [];
                const checked = fields[type] ?? [];
                return <Stack key={type} gap={4}>
                  <Text size="sm" fw={600}>{type}</Text>
                  {Array.from(new Set([...available, ...checked])).sort().map(key => (
                    <Checkbox key={key} label={key} checked={checked.includes(key)} disabled={locked || !catalogue.isSuccess}
                      description={available.includes(key) ? undefined : __("Unavailable in the conversation profile", TEXT_DOMAIN)}
                      onChange={event => {
                        const next = { ...fields };
                        const selection = event.currentTarget.checked ? [...checked, key] : checked.filter(field => field !== key);
                        if (selection.length) next[type] = selection; else delete next[type];
                        onFieldsChange(next);
                      }} />
                  ))}
                </Stack>;
              })}
              {catalogue.isSuccess && !types.length && <Text size="sm">{__("Enable structured fields in the conversation profile to make them selectable here.", TEXT_DOMAIN)}</Text>}
            </>}
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
