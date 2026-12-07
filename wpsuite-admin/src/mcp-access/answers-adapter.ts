import type { KnowledgeAudienceAdapter } from "./knowledge-audiences-adapter";

export type AnswersToolGrant = "read" | "invoke";

interface AnswersAdapter {
  commerce: KnowledgeAudienceAdapter;
  context(): string;
  classifyError(error: unknown): string;
  request<T>(path: "/kb/external-answers" | "/kb/external-answers/public", method: "GET" | "PUT", body?: unknown): Promise<T>;
  publicOrigin(): Promise<string | null>;
  tools(workspaceId: string, siteId: string, context: string):
    Promise<{ tools: { id: string; label: string; description?: string; readOnly: boolean }[]; choicesByType: Record<string, string[]> }>;
}

declare global {
  interface Window {
    smartcloudAnswersMcpAdapter?: AnswersAdapter;
    smartcloudMcpEditors?: { adminEndpoint: string | null; answersAvailable: boolean | null;
      commerceActive: boolean;
      missingProducts?: Partial<Record<"ai-editing" | "answers" | "login-access", {
        product: string; state: "inactive" | "not_installed"; message: string; action?: { label: string; url: string } | null;
      }>>;
    };
  }
}

export function answersAdapter(): AnswersAdapter {
  if (!window.smartcloudAnswersMcpAdapter) throw new Error("Answers settings adapter is unavailable.");
  return window.smartcloudAnswersMcpAdapter;
}
