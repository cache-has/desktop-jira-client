import {
  jiraRequest,
  describeJiraError,
  JiraHttpError,
  type AccountCredential,
  type RequestOptions,
} from "./client";
import { markdownToAdf } from "../markdown";
import type {
  Myself,
  JiraProject,
  JiraUser,
  IssueType,
  IssuePriority,
  Board,
  BoardConfiguration,
  Issue,
  Sprint,
  Transition,
  Comment,
  Filter,
  Page,
  ChangeHistory,
} from "../../types/jira";

/** Helper for write requests that return no useful body (or just a created ref). */
async function send<T = unknown>(
  account: AccountCredential,
  path: string,
  method: RequestOptions["method"],
  body?: unknown,
): Promise<T> {
  const res = await jiraRequest<T>(account, path, { method, body });
  if (!res.ok) throw new JiraHttpError(res.status, describeJiraError(res.status, res.body));
  return res.body;
}

/** GET helper that throws a descriptive error on non-2xx responses. */
async function get<T>(
  account: AccountCredential,
  path: string,
  query?: RequestOptions["query"],
): Promise<T> {
  const res = await jiraRequest<T>(account, path, { query });
  if (!res.ok) throw new JiraHttpError(res.status, describeJiraError(res.status, res.body));
  return res.body;
}

/** Default issue fields requested for cards/lists — keeps payloads small. */
const LIST_FIELDS = "summary,status,assignee,priority,issuetype,parent,updated";

// --- Identity ---------------------------------------------------------------

export async function getMyself(account: AccountCredential): Promise<Myself> {
  return get<Myself>(account, "/rest/api/3/myself");
}

// --- Pagination helpers -----------------------------------------------------

/** Drain a `{ values, isLast }` agile/platform paginated endpoint. */
async function getAllValues<T>(
  account: AccountCredential,
  path: string,
  query: Record<string, string | number> = {},
  cap = 1000,
): Promise<T[]> {
  const out: T[] = [];
  const maxResults = 50;
  let startAt = 0;
  for (;;) {
    const page = await get<Page<T>>(account, path, {
      ...query,
      startAt,
      maxResults,
    });
    const values = page.values ?? [];
    out.push(...values);
    if (page.isLast || values.length < maxResults || out.length >= cap) break;
    startAt += maxResults;
  }
  return out;
}

/** Drain an `{ issues, total }` agile issue endpoint. */
async function getAllIssues(
  account: AccountCredential,
  path: string,
  query: Record<string, string | number> = {},
  cap = 500,
): Promise<Issue[]> {
  const out: Issue[] = [];
  const maxResults = 100;
  let startAt = 0;
  for (;;) {
    const page = await get<{ issues?: Issue[]; total?: number }>(
      account,
      path,
      { ...query, startAt, maxResults },
    );
    const issues = page.issues ?? [];
    out.push(...issues);
    if (issues.length < maxResults || out.length >= cap) break;
    startAt += maxResults;
  }
  return out;
}

// --- Projects ---------------------------------------------------------------

export async function getProjects(
  account: AccountCredential,
  query?: string,
): Promise<JiraProject[]> {
  return getAllValues<JiraProject>(account, "/rest/api/3/project/search", {
    orderBy: "name",
    ...(query ? { query } : {}),
  });
}

// --- Boards -----------------------------------------------------------------

export async function getBoards(account: AccountCredential): Promise<Board[]> {
  return getAllValues<Board>(account, "/rest/agile/1.0/board");
}

export async function getBoardConfiguration(
  account: AccountCredential,
  boardId: number,
): Promise<BoardConfiguration> {
  return get<BoardConfiguration>(
    account,
    `/rest/agile/1.0/board/${boardId}/configuration`,
  );
}

export async function getBoardIssues(
  account: AccountCredential,
  boardId: number,
): Promise<Issue[]> {
  return getAllIssues(account, `/rest/agile/1.0/board/${boardId}/issue`, {
    fields: LIST_FIELDS,
  });
}

export async function getBacklogIssues(
  account: AccountCredential,
  boardId: number,
): Promise<Issue[]> {
  return getAllIssues(account, `/rest/agile/1.0/board/${boardId}/backlog`, {
    fields: LIST_FIELDS,
  });
}

export async function getSprintIssues(
  account: AccountCredential,
  boardId: number,
  sprintId: number,
): Promise<Issue[]> {
  return getAllIssues(
    account,
    `/rest/agile/1.0/board/${boardId}/sprint/${sprintId}/issue`,
    { fields: LIST_FIELDS },
  );
}

/** Active + future sprints for a board. Returns [] for boards without sprints. */
export async function getSprints(
  account: AccountCredential,
  boardId: number,
): Promise<Sprint[]> {
  const res = await jiraRequest<Page<Sprint>>(
    account,
    `/rest/agile/1.0/board/${boardId}/sprint`,
    { query: { state: "active,future" } },
  );
  // Kanban / non-sprint boards reject this endpoint — treat as "no sprints".
  if (!res.ok) {
    if (res.status === 400 || res.status === 404) return [];
    throw new JiraHttpError(res.status, describeJiraError(res.status, res.body));
  }
  return res.body.values ?? [];
}

// --- Issues -----------------------------------------------------------------

const DETAIL_FIELDS =
  "summary,description,status,assignee,reporter,priority,issuetype,labels,components,parent,subtasks,attachment,project,created,updated,duedate";

export async function getIssue(
  account: AccountCredential,
  issueKey: string,
): Promise<Issue> {
  return get<Issue>(account, `/rest/api/3/issue/${issueKey}`, {
    fields: DETAIL_FIELDS,
  });
}

/**
 * Full status/field history for an issue, oldest first. Drains the paginated
 * `/changelog` endpoint so issues with long histories aren't truncated.
 */
export async function getIssueChangelog(
  account: AccountCredential,
  issueKey: string,
): Promise<ChangeHistory[]> {
  return getAllValues<ChangeHistory>(
    account,
    `/rest/api/3/issue/${issueKey}/changelog`,
  );
}

// --- Issue create / edit / transition ---------------------------------------

export interface CreateIssueInput {
  projectId: string;
  issueTypeId: string;
  summary: string;
  description?: string;
  assigneeId?: string;
  priorityId?: string;
}

export async function createIssue(
  account: AccountCredential,
  input: CreateIssueInput,
): Promise<{ id: string; key: string }> {
  const fields: Record<string, unknown> = {
    project: { id: input.projectId },
    issuetype: { id: input.issueTypeId },
    summary: input.summary,
  };
  if (input.description) fields.description = markdownToAdf(input.description);
  if (input.assigneeId) fields.assignee = { accountId: input.assigneeId };
  if (input.priorityId) fields.priority = { id: input.priorityId };
  return send<{ id: string; key: string }>(
    account,
    "/rest/api/3/issue",
    "POST",
    { fields },
  );
}

/** Patch arbitrary issue fields (summary, priority, description, …). */
export async function updateIssueFields(
  account: AccountCredential,
  issueKey: string,
  fields: Record<string, unknown>,
): Promise<void> {
  await send(account, `/rest/api/3/issue/${issueKey}`, "PUT", { fields });
}

export async function assignIssue(
  account: AccountCredential,
  issueKey: string,
  accountId: string | null,
): Promise<void> {
  await send(account, `/rest/api/3/issue/${issueKey}/assignee`, "PUT", {
    accountId,
  });
}

export async function getTransitions(
  account: AccountCredential,
  issueKey: string,
): Promise<Transition[]> {
  const body = await get<{ transitions?: Transition[] }>(
    account,
    `/rest/api/3/issue/${issueKey}/transitions`,
    { expand: "transitions.fields" },
  );
  return body.transitions ?? [];
}

export interface TransitionPayload {
  fields?: Record<string, unknown>;
  update?: Record<string, unknown>;
}

export async function transitionIssue(
  account: AccountCredential,
  issueKey: string,
  transitionId: string,
  payload?: TransitionPayload,
): Promise<void> {
  await send(account, `/rest/api/3/issue/${issueKey}/transitions`, "POST", {
    transition: { id: transitionId },
    ...(payload?.fields ? { fields: payload.fields } : {}),
    ...(payload?.update ? { update: payload.update } : {}),
  });
}

// --- Comments ---------------------------------------------------------------

export async function getComments(
  account: AccountCredential,
  issueKey: string,
): Promise<Comment[]> {
  const body = await get<{ comments?: Comment[] }>(
    account,
    `/rest/api/3/issue/${issueKey}/comment`,
    { orderBy: "created" },
  );
  return body.comments ?? [];
}

export async function addComment(
  account: AccountCredential,
  issueKey: string,
  text: string,
): Promise<void> {
  await send(account, `/rest/api/3/issue/${issueKey}/comment`, "POST", {
    body: markdownToAdf(text),
  });
}

// --- Metadata for the create / edit forms -----------------------------------

export async function getProjectIssueTypes(
  account: AccountCredential,
  projectKeyOrId: string,
): Promise<IssueType[]> {
  const project = await get<{ issueTypes?: IssueType[] }>(
    account,
    `/rest/api/3/project/${projectKeyOrId}`,
  );
  return project.issueTypes ?? [];
}

export async function getPriorities(
  account: AccountCredential,
): Promise<IssuePriority[]> {
  return getAllValues<IssuePriority>(account, "/rest/api/3/priority/search");
}

export async function searchAssignableUsers(
  account: AccountCredential,
  projectKey: string,
  query: string,
): Promise<JiraUser[]> {
  return get<JiraUser[]>(account, "/rest/api/3/user/assignable/search", {
    project: projectKey,
    query,
    maxResults: 20,
  });
}

// --- Backlog / sprint moves -------------------------------------------------

/** Move issues into a sprint (from backlog or another sprint). */
export async function moveIssuesToSprint(
  account: AccountCredential,
  sprintId: number,
  issueKeys: string[],
): Promise<void> {
  await send(account, `/rest/agile/1.0/sprint/${sprintId}/issue`, "POST", {
    issues: issueKeys,
  });
}

/** Move issues to the backlog (removing them from any sprint). */
export async function moveIssuesToBacklog(
  account: AccountCredential,
  issueKeys: string[],
): Promise<void> {
  await send(account, "/rest/agile/1.0/backlog/issue", "POST", {
    issues: issueKeys,
  });
}

// --- Filters ----------------------------------------------------------------

export async function getFavouriteFilters(
  account: AccountCredential,
): Promise<Filter[]> {
  return get<Filter[]>(account, "/rest/api/3/filter/favourite");
}

// --- JQL search -------------------------------------------------------------

export interface SearchResult {
  issues: Issue[];
  nextPageToken?: string;
  isLast?: boolean;
}

/** Search via the current `/search/jql` endpoint (POST). */
export async function searchJql(
  account: AccountCredential,
  jql: string,
  maxResults = 50,
): Promise<SearchResult> {
  const res = await jiraRequest<SearchResult>(account, "/rest/api/3/search/jql", {
    method: "POST",
    body: {
      jql,
      maxResults,
      fields: LIST_FIELDS.split(","),
    },
  });
  if (!res.ok) throw new JiraHttpError(res.status, describeJiraError(res.status, res.body));
  return res.body;
}
