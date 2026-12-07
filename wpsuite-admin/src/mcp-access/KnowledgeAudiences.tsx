import {
  Alert,
  Badge,
  Button,
  Card,
  Group,
  Loader,
  Select,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { __ } from "@wordpress/i18n";
import { TEXT_DOMAIN } from "@smart-cloud/wpsuite-core";
import { modals } from "@mantine/modals";
import { answersAdapter } from "./answers-adapter";
import type { CommerceKnowledgePolicy } from "./knowledge-audiences-adapter";

/** An administrator authors rules; only the backend produces authorization metadata. */
export default function CommerceKnowledgeAccess({
  accountId,
  siteId,
  active,
}: {
  accountId: string;
  siteId: string;
  active: boolean;
}) {
  const { context: commerceKnowledgeContext, commerce } = answersAdapter();
  const { audienceValue, parseAudience, matchingCommerceBinding, policyUsesAvailableGroups, siteContext, searchPosts,
    fetchCommerceKnowledgeAccess, fetchAppliedCommerceAccess, saveCommerceKnowledgeAccess, requestKnowledgeSyncFullResync } = commerce;
  const [draft, setDraft] = useState<CommerceKnowledgePolicy | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [resyncRequired, setResyncRequired] = useState(false);
  const [postSearch, setPostSearch] = useState("");
  const [postId, setPostId] = useState<string | null>(null);
  const [taxonomy, setTaxonomy] = useState<string | null>(null);
  const [termSearch, setTermSearch] = useState("");
  const [term, setTerm] = useState<string | null>(null);
  const [audience, setAudience] = useState("public");
  const [initialContext] = useState(commerceKnowledgeContext);
  const generation = useRef(0);
  const draftETag = useRef<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      generation.current += 1;
    };
  }, []);
  const contextCurrent = () =>
    alive.current && initialContext === commerceKnowledgeContext();
  const setup = useQuery({
    enabled: active,
    queryKey: ["kb-commerce-access", accountId, siteId, initialContext],
    retry: false,
    staleTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const local = await siteContext();
      if (!local.plugins.commerce || !local.plugins.gatey)
        throw new Error(
          __(
            "Activate Commerce and Gatey before configuring paid knowledge access.",
            TEXT_DOMAIN,
          ),
        );
      if (local.siteId !== siteId || local.accountId !== accountId)
        throw new Error(
          __(
            "The Hub site connection changed. Reload Knowledge Base settings.",
            TEXT_DOMAIN,
          ),
        );
      const [backend, applied] = await Promise.all([
        fetchCommerceKnowledgeAccess(),
        fetchAppliedCommerceAccess(),
      ]);
      if (!contextCurrent())
        throw new Error(
          __(
            "The backend profile changed. Reload Knowledge Base settings.",
            TEXT_DOMAIN,
          ),
        );
      if (
        backend.capabilityVersion !== 1 ||
        !backend.configured ||
        !backend.binding
      )
        throw new Error(
          __(
            "Update and configure the AI-Kit backend for Commerce knowledge access first.",
            TEXT_DOMAIN,
          ),
        );
      if (
        !matchingCommerceBinding(backend.binding, applied) ||
        applied.siteId !== siteId
      )
        throw new Error(
          __(
            "AI-Kit and Commerce must use the same site, deployment, Cognito pool and Stripe account/mode.",
            TEXT_DOMAIN,
          ),
        );
      if (
        !local.transport?.enrolled ||
        !local.transport.commerceKnowledgeAccessSupported
      )
        throw new Error(
          __(
            "Enroll and verify Knowledge Sync against a backend supporting Commerce access before editing these rules.",
            TEXT_DOMAIN,
          ),
        );
      if (
        backend.policy &&
        (backend.policy.siteId !== siteId ||
          backend.policy.workspaceId !== accountId)
      )
        throw new Error(
          __(
            "The saved access policy belongs to another site connection.",
            TEXT_DOMAIN,
          ),
        );
      return { local, backend, applied };
    },
  });
  const terms = useQuery({
    queryKey: ["kb-commerce-terms", accountId, siteId, initialContext, taxonomy, termSearch],
    retry: false,
    enabled: active && !!taxonomy && !!setup.data,
    queryFn: () =>
      siteContext(taxonomy!, termSearch),
  });
  const posts = useQuery({
    queryKey: ["kb-commerce-posts", accountId, siteId, initialContext, postSearch],
    queryFn: () => searchPosts(postSearch, 30),
    enabled: active && !!setup.data,
    retry: false,
  });
  const saved = setup.data?.backend.policy;
  const privateArticles = setup.data?.local.privateArticles ?? [];
  const privateArticlesSupported = setup.data?.local.transport?.commercePrivateArticlesSupported;
  const selectedPrivateArticle = privateArticles.find(
    (article) => article.postId === postId,
  );
  const current = draft ??
    saved ?? {
      schemaVersion: 1 as const,
      workspaceId: accountId,
      siteId,
      defaultAudience: "public" as const,
      postRules: [],
      taxonomyRules: [],
    };
  const options = [
    { value: "public", label: __("Public knowledge", TEXT_DOMAIN) },
    { value: "authenticated", label: __("Signed-in visitors", TEXT_DOMAIN) },
    ...Array.from(
      new Set(
        setup.data?.applied.featureMappings.map((row) => row.group) ?? [],
      ),
    ).map((group) => ({
      value: `group:${group}`,
      label: `${setup.data?.applied.featureMappings
        .filter((row) => row.group === group)
        .map((row) => row.feature)
        .join(", ")} — ${group}`,
    })),
  ];
  const label = (value: typeof current.defaultAudience) =>
    options.find((option) => option.value === audienceValue(value))?.label ??
    audienceValue(value);
  const change = (policy: CommerceKnowledgePolicy) => {
    if (!draft) draftETag.current = setup.data?.backend.eTag ?? null;
    setDraft(policy);
    setMessage("");
  };
  const save = async () => {
    const operation = ++generation.current;
    setBusy(true);
    setMessage("");
    try {
      if (!contextCurrent() || !setup.data)
        throw new Error(
          __("Reload access settings before saving.", TEXT_DOMAIN),
        );
      const applied = await fetchAppliedCommerceAccess();
      if (
        !matchingCommerceBinding(setup.data.backend.binding!, applied) ||
        !policyUsesAvailableGroups(current, applied.featureMappings)
      )
        throw new Error(
          __(
            "Commerce mappings changed. Reload and review your selections.",
            TEXT_DOMAIN,
          ),
        );
      if (!contextCurrent() || operation !== generation.current) return;
      await saveCommerceKnowledgeAccess(
        current,
        draft ? draftETag.current : setup.data.backend.eTag,
        setup.data.backend.binding!,
      );
      if (!contextCurrent() || operation !== generation.current) return;
      setDraft(null);
      setResyncRequired(true);
      setMessage(
        __(
          "Access policy saved. Previous indexed versions are now excluded. Queue a full source resync and wait for Knowledge Base ingestion before testing access.",
          TEXT_DOMAIN,
        ),
      );
      await setup.refetch();
    } catch (error) {
      if (contextCurrent() && operation === generation.current)
        setMessage(
          error instanceof Error
            ? error.message
            : __("Access settings could not be saved.", TEXT_DOMAIN),
        );
    } finally {
      if (alive.current && operation === generation.current) setBusy(false);
    }
  };
  return (
    <Card withBorder>
      <Stack>
        <Group justify="space-between">
          <Title order={5}>{__("Knowledge access", TEXT_DOMAIN)}</Title>
          {saved && <Badge>{__("Configured", TEXT_DOMAIN)}</Badge>}
          <Button
            variant="subtle"
            size="xs"
            disabled={busy || setup.isFetching}
            onClick={() => {
              const reload = () => {
                setDraft(null);
                setMessage("");
                void setup.refetch();
              };
              if (!draft) reload();
              else
                modals.openConfirmModal({
                  title: __("Reload saved access settings?", TEXT_DOMAIN),
                  children: __(
                    "Your unsaved changes will be discarded. The backend policy will not be changed.",
                    TEXT_DOMAIN,
                  ),
                  labels: {
                    confirm: __("Reload settings", TEXT_DOMAIN),
                    cancel: __("Keep editing", TEXT_DOMAIN),
                  },
                  onConfirm: reload,
                });
            }}
          >
            {__("Reload saved settings", TEXT_DOMAIN)}
          </Button>
        </Group>
        <Text size="sm">
          {__(
            "Choose who may use each source in AI answers. A source override takes priority over its assigned category rules. Different category audiences on one source require an explicit source override.",
            TEXT_DOMAIN,
          )}
        </Text>
        <Alert color="blue">
          {__(
            "These rules protect Knowledge Base retrieval. They do not make the original WordPress page, media or public source URL private. Category rules match exact assigned terms; child categories are not inherited.",
            TEXT_DOMAIN,
          )}
        </Alert>
        {setup.isFetching && (
          <Group>
            <Loader size="sm" />
            <Text size="sm">
              {__(
                "Checking Commerce, identity and Knowledge Sync…",
                TEXT_DOMAIN,
              )}
            </Text>
          </Group>
        )}
        {setup.error && (
          <Alert color="orange">
            <Text size="sm">{setup.error.message}</Text>
            <Button variant="subtle" onClick={() => void setup.refetch()}>
              {__("Check again", TEXT_DOMAIN)}
            </Button>
          </Alert>
        )}
        {!!setup.data && (
          <>
            {setup.data.applied.featureMappings.length === 0 && (
              <Text size="sm">
                {__(
                  "No subscription groups are configured. You can save rules for public knowledge and signed-in visitors.",
                  TEXT_DOMAIN,
                )}
              </Text>
            )}
            <Select
              label={__("Default knowledge audience", TEXT_DOMAIN)}
              data={options}
              value={audienceValue(current.defaultAudience)}
              disabled={busy}
              onChange={(value) =>
                value &&
                change({ ...current, defaultAudience: parseAudience(value) })
              }
            />
            <Text size="sm" fw={600}>
              {__("Source overrides", TEXT_DOMAIN)}
            </Text>
            {privateArticles.length > 0 && !privateArticlesSupported && (
              <Alert color="orange">
                {__("Update the AI-Kit backend to index protected Commerce articles.", TEXT_DOMAIN)}
              </Alert>
            )}
            {current.postRules.map((row, i) => (
              <Group key={row.postId} justify="space-between">
                <Text size="sm">
                  {posts.data?.find(
                    (post) => String(post.post_id) === row.postId,
                  )?.post_title ??
                    privateArticles.find((article) => article.postId === row.postId)?.title ??
                    `${__("Source", TEXT_DOMAIN)} #${row.postId}`}{" "}
                  · {label(row.audience)}
                </Text>
                <Button
                  size="xs"
                  color="red"
                  variant="subtle"
                  disabled={busy}
                  onClick={() =>
                    change({
                      ...current,
                      postRules: current.postRules.filter(
                        (_, index) => index !== i,
                      ),
                    })
                  }
                >
                  {__("Remove override", TEXT_DOMAIN)}
                </Button>
              </Group>
            ))}
            <Select
              label={__("Search a WordPress source", TEXT_DOMAIN)}
              placeholder={__("Search by title or ID", TEXT_DOMAIN)}
              searchable
              searchValue={postSearch}
              onSearchChange={setPostSearch}
              filter={({ options: values }) => values}
              data={[
                ...(posts.data ?? []).map((post) => ({
                  value: String(post.post_id),
                  label: `${post.post_title} (${post.post_type_label} #${post.post_id})`,
                })),
                ...(privateArticlesSupported ? privateArticles : []).filter((article) =>
                  `${article.title} ${article.postId}`.toLowerCase().includes(postSearch.trim().toLowerCase())
                ).map((article) => ({
                  value: article.postId,
                  label: `${article.title} (${__("Protected article", TEXT_DOMAIN)} #${article.postId})`,
                })),
              ]}
              value={postId}
              onChange={setPostId}
              disabled={busy}
            />
            <Select
              label={__("Required audience", TEXT_DOMAIN)}
              data={options}
              value={selectedPrivateArticle ? `group:${selectedPrivateArticle.group}` : audience}
              onChange={(value) => value && setAudience(value)}
              disabled={busy || !!selectedPrivateArticle}
            />
            <Button
              variant="light"
              disabled={
                busy ||
                !postId ||
                (!!selectedPrivateArticle && !options.some((option) => option.value === `group:${selectedPrivateArticle.group}`)) ||
                current.postRules.some((row) => row.postId === postId) ||
                current.postRules.length >= 100
              }
              onClick={() => {
                if (postId) {
                  change({
                    ...current,
                    postRules: [
                      ...current.postRules,
                      { postId, audience: selectedPrivateArticle
                        ? { group: selectedPrivateArticle.group }
                        : parseAudience(audience) },
                    ],
                  });
                  setPostId(null);
                }
              }}
            >
              {__("Add source override", TEXT_DOMAIN)}
            </Button>
            <Text size="sm" fw={600}>
              {__("Category and taxonomy rules", TEXT_DOMAIN)}
            </Text>
            {current.taxonomyRules.map((row, i) => (
              <Group
                key={`${row.taxonomy}:${row.slug}`}
                justify="space-between"
              >
                <Text size="sm">
                  {terms.data?.terms.find(
                    (term) =>
                      term.taxonomy === row.taxonomy && term.slug === row.slug,
                  )?.label ?? row.slug}{" "}
                  ({row.taxonomy}) · {label(row.audience)}
                </Text>
                <Button
                  size="xs"
                  color="red"
                  variant="subtle"
                  disabled={busy}
                  onClick={() =>
                    change({
                      ...current,
                      taxonomyRules: current.taxonomyRules.filter(
                        (_, index) => index !== i,
                      ),
                    })
                  }
                >
                  {__("Remove rule", TEXT_DOMAIN)}
                </Button>
              </Group>
            ))}
            <Select
              label={__("Taxonomy", TEXT_DOMAIN)}
              data={setup.data.local.taxonomies}
              value={taxonomy}
              onChange={(value) => {
                setTaxonomy(value);
                setTerm(null);
                setTermSearch("");
              }}
              disabled={busy}
            />
            {taxonomy && (
              <>
                <TextInput
                  label={__("Search categories or terms", TEXT_DOMAIN)}
                  value={termSearch}
                  onChange={(event) => {
                    setTermSearch(event.currentTarget.value);
                    setTerm(null);
                  }}
                />
                <Select
                  label={__("Assigned category or term", TEXT_DOMAIN)}
                  data={(terms.data?.terms ?? []).map((row) => ({
                    value: row.slug,
                    label: row.label,
                  }))}
                  value={term}
                  onChange={setTerm}
                  disabled={busy || terms.isFetching}
                />
                {terms.isFetching && <Loader size="sm" />}
                {terms.error && (
                  <Alert color="red">{terms.error.message}</Alert>
                )}
                {terms.data?.hasMore && (
                  <Text size="xs" c="dimmed">
                    {__(
                      "More terms are available. Narrow your search.",
                      TEXT_DOMAIN,
                    )}
                  </Text>
                )}
                <Button
                  variant="light"
                  disabled={
                    busy ||
                    !term ||
                    current.taxonomyRules.some(
                      (row) => row.taxonomy === taxonomy && row.slug === term,
                    ) ||
                    current.taxonomyRules.length >= 100
                  }
                  onClick={() => {
                    if (term) {
                      change({
                        ...current,
                        taxonomyRules: [
                          ...current.taxonomyRules,
                          {
                            taxonomy,
                            slug: term,
                            audience: parseAudience(audience),
                          },
                        ],
                      });
                      setTerm(null);
                    }
                  }}
                >
                  {__(
                    "Add category rule using the selected audience",
                    TEXT_DOMAIN,
                  )}
                </Button>
              </>
            )}
            <Alert color="orange">
              {__(
                "Saving a policy excludes older indexed versions immediately. Source and category assignment edits take effect after the approved content is synchronized and ingested. Existing content review and static publication gates still apply.",
                TEXT_DOMAIN,
              )}
            </Alert>
            <Group justify="flex-end">
              <Button
                variant="default"
                disabled={busy || !draft}
                onClick={() => setDraft(null)}
              >
                {__("Discard changes", TEXT_DOMAIN)}
              </Button>
              <Button
                loading={busy}
                disabled={!draft && !!saved}
                onClick={() =>
                  modals.openConfirmModal({
                    title: __("Apply knowledge access policy?", TEXT_DOMAIN),
                    children: __(
                      "All previous indexed versions will be excluded until approved sources are synchronized and ingested again. This does not publish WordPress content or grant a subscription.",
                      TEXT_DOMAIN,
                    ),
                    labels: {
                      confirm: __("Save access policy", TEXT_DOMAIN),
                      cancel: __("Cancel", TEXT_DOMAIN),
                    },
                    onConfirm: () => void save(),
                  })
                }
              >
                {__("Save access policy", TEXT_DOMAIN)}
              </Button>
            </Group>
          </>
        )}
        {message && <Alert color="blue">{message}</Alert>}
        {(resyncRequired || saved) && (
          <Button
            variant="light"
            disabled={busy}
            onClick={() =>
              modals.openConfirmModal({
                title: __("Queue full source resync?", TEXT_DOMAIN),
                children: __(
                  "This queues enabled sources through their existing review and publication rules. Wait for synchronization and Knowledge Base ingestion to finish before verifying access.",
                  TEXT_DOMAIN,
                ),
                labels: {
                  confirm: __("Queue resync", TEXT_DOMAIN),
                  cancel: __("Cancel", TEXT_DOMAIN),
                },
                onConfirm: () => {
                  if (!contextCurrent()) return;
                  setBusy(true);
                  void requestKnowledgeSyncFullResync()
                    .then(() => {
                      if (contextCurrent())
                        setMessage(
                          __(
                            "Source resync queued. Review Knowledge Sync and ingestion status for completion.",
                            TEXT_DOMAIN,
                          ),
                        );
                    })
                    .catch((error) => {
                      if (contextCurrent())
                        setMessage(
                          error instanceof Error
                            ? error.message
                            : __("Resync could not be queued.", TEXT_DOMAIN),
                        );
                    })
                    .finally(() => {
                      if (alive.current) setBusy(false);
                    });
                },
              })
            }
          >
            {__("Queue full source resync", TEXT_DOMAIN)}
          </Button>
        )}
      </Stack>
    </Card>
  );
}
