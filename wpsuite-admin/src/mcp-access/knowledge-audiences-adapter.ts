/** Public configuration only. Billing grants always come from the Commerce runtime. */
export type KnowledgeAudience = "public" | "authenticated" | { group: string };
export interface CommerceKnowledgePolicy {
  schemaVersion: 1;
  revision?: number;
  workspaceId: string;
  siteId: string;
  defaultAudience: KnowledgeAudience;
  postRules: Array<{ postId: string; audience: KnowledgeAudience }>;
  taxonomyRules: Array<{
    taxonomy: string;
    slug: string;
    audience: KnowledgeAudience;
  }>;
}
export interface CommerceAccessBinding {
  deploymentId: string;
  siteId: string;
  userPoolId: string;
  stripeAccountId: string;
  mode: "test" | "live";
  policyVersion?: string;
}
export interface CommerceAccessState {
  capabilityVersion: 1;
  configured: boolean;
  binding?: CommerceAccessBinding;
  policy: CommerceKnowledgePolicy | null;
  eTag: string | null;
}
export interface AppliedCommerceAccess extends CommerceAccessBinding {
  schemaVersion: 1;
  featureMappings: Array<{ feature: string; group: string }>;
}

export interface KnowledgeSiteContext {
  siteId: string;
  accountId: string;
  plugins: { commerce: boolean; gatey: boolean };
  taxonomies: Array<{ value: string; label: string }>;
  terms: Array<{ taxonomy: string; slug: string; label: string }>;
  privateArticles?: Array<{ postId: string; title: string; group: string }>;
  hasMore: boolean;
  transport?: {
    configured: boolean;
    enrolled: boolean;
    bindingStatus: string;
    commerceKnowledgeAccessSupported: boolean;
    commercePrivateArticlesSupported?: boolean;
  };
}

export interface KnowledgeAudienceAdapter {
  siteContext(taxonomy?: string, search?: string): Promise<KnowledgeSiteContext>;
  searchPosts(query: string, limit: number): Promise<Array<{ post_id: number; post_title: string; post_type_label: string }>>;
  fetchCommerceKnowledgeAccess(): Promise<CommerceAccessState>;
  fetchAppliedCommerceAccess(): Promise<AppliedCommerceAccess>;
  saveCommerceKnowledgeAccess(policy: CommerceKnowledgePolicy, expectedETag: string | null, binding: CommerceAccessBinding): Promise<unknown>;
  requestKnowledgeSyncFullResync(): Promise<unknown>;
  audienceValue(value: KnowledgeAudience): string;
  parseAudience(value: string): KnowledgeAudience;
  matchingCommerceBinding(left: CommerceAccessBinding, right: CommerceAccessBinding): boolean;
  policyUsesAvailableGroups(policy: CommerceKnowledgePolicy, mappings: AppliedCommerceAccess["featureMappings"]): boolean;
}
