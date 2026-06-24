import { invoke } from "@tauri-apps/api/core";
import type { JiraErrorBody } from "../../types/jira";

/** Minimal credential bundle needed to issue an authenticated request. */
export interface AccountCredential {
  id: string; // local account id (also the keychain key)
  baseUrl: string; // https://your-domain.atlassian.net
  email: string;
}

export interface JiraResponse<T = unknown> {
  status: number;
  ok: boolean;
  body: T;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
}

function toQueryPairs(
  query: RequestOptions["query"],
): [string, string][] | undefined {
  if (!query) return undefined;
  const pairs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => [k, String(v)] as [string, string]);
  return pairs.length ? pairs : undefined;
}

/**
 * Issue an authenticated request to Jira via the Rust backend. The API token
 * is read from the OS keychain in Rust and never enters the JS layer.
 *
 * Resolves for any HTTP status — inspect `ok`/`status` on the result. Rejects
 * only on transport or keychain failures.
 */
export async function jiraRequest<T = unknown>(
  account: AccountCredential,
  path: string,
  options: RequestOptions = {},
): Promise<JiraResponse<T>> {
  return invoke<JiraResponse<T>>("jira_request", {
    req: {
      account_id: account.id,
      base_url: account.baseUrl,
      email: account.email,
      method: options.method ?? "GET",
      path,
      query: toQueryPairs(options.query),
      body: options.body ?? null,
    },
  });
}

/** Error carrying the HTTP status so callers can react to 401/403 specifically. */
export class JiraHttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "JiraHttpError";
    this.status = status;
  }
}

/** Build a human-readable message from a Jira error response body. */
export function describeJiraError(status: number, body: unknown): string {
  const err = body as JiraErrorBody | null;
  const parts: string[] = [];
  if (err?.errorMessages?.length) parts.push(...err.errorMessages);
  if (err?.errors) parts.push(...Object.values(err.errors));
  if (parts.length) return parts.join(" ");
  if (status === 401) return "Authentication failed — check your email and API token.";
  if (status === 403) return "Permission denied for this resource.";
  if (status === 404) return "Resource not found.";
  return `Request failed with status ${status}.`;
}

// --- Credential management commands -----------------------------------------

export async function saveToken(accountId: string, token: string): Promise<void> {
  await invoke("save_token", { accountId, token });
}

export async function deleteToken(accountId: string): Promise<void> {
  await invoke("delete_token", { accountId });
}

export async function hasToken(accountId: string): Promise<boolean> {
  return invoke<boolean>("has_token", { accountId });
}

/** Upload local files (by absolute path) as attachments on an issue. */
export async function uploadAttachments(
  account: AccountCredential,
  issueKey: string,
  paths: string[],
): Promise<void> {
  await invoke("upload_attachments", {
    accountId: account.id,
    baseUrl: account.baseUrl,
    email: account.email,
    issueKey,
    paths,
  });
}
