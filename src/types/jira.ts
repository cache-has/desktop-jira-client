// Shapes for the subset of the Jira Cloud REST API the app consumes.
// Expanded incrementally as features land.

export interface AvatarUrls {
  "16x16"?: string;
  "24x24"?: string;
  "32x32"?: string;
  "48x48"?: string;
}

export interface Myself {
  accountId: string;
  displayName: string;
  emailAddress?: string;
  avatarUrls?: AvatarUrls;
  active?: boolean;
  timeZone?: string;
}

/** Standard Jira error payload returned on 4xx/5xx responses. */
export interface JiraErrorBody {
  errorMessages?: string[];
  errors?: Record<string, string>;
}

// --- Core domain objects ----------------------------------------------------

export interface JiraUser {
  accountId: string;
  displayName: string;
  emailAddress?: string;
  avatarUrls?: AvatarUrls;
}

export interface JiraProject {
  id: string;
  key: string;
  name: string;
  avatarUrls?: AvatarUrls;
  projectTypeKey?: string;
  simplified?: boolean;
}

export interface IssueType {
  id: string;
  name: string;
  iconUrl?: string;
  subtask?: boolean;
}

export interface StatusCategory {
  id: number;
  key: string; // "new" | "indeterminate" | "done"
  name: string;
  colorName?: string;
}

export interface IssueStatus {
  id: string;
  name: string;
  statusCategory?: StatusCategory;
}

export interface IssuePriority {
  id: string;
  name: string;
  iconUrl?: string;
}

export interface Attachment {
  id: string;
  filename: string;
  size?: number;
  mimeType?: string;
  created?: string;
  content?: string; // download URL
  author?: JiraUser;
}

export interface Component {
  id: string;
  name: string;
}

export interface IssueFields {
  summary: string;
  status?: IssueStatus;
  assignee?: JiraUser | null;
  reporter?: JiraUser | null;
  priority?: IssuePriority | null;
  issuetype?: IssueType;
  labels?: string[];
  components?: Component[];
  created?: string;
  updated?: string;
  duedate?: string | null;
  description?: unknown; // Atlassian Document Format
  parent?: { id: string; key: string; fields?: { summary?: string } };
  subtasks?: Issue[];
  attachment?: Attachment[];
  project?: JiraProject;
  [key: string]: unknown;
}

export interface Issue {
  id: string;
  key: string;
  fields: IssueFields;
}

export interface Board {
  id: number;
  name: string;
  type: string; // "scrum" | "kanban" | "simple"
  location?: { projectKey?: string; projectName?: string; name?: string };
}

export interface BoardColumn {
  name: string;
  statuses: { id: string }[];
}

export interface BoardConfiguration {
  id: number;
  name: string;
  columnConfig: { columns: BoardColumn[]; constraintType?: string };
}

export interface Sprint {
  id: number;
  name: string;
  state: string; // "active" | "future" | "closed"
  startDate?: string;
  endDate?: string;
  goal?: string;
}

export interface FieldSchema {
  type: string; // string | number | date | datetime | option | resolution | user | array | priority | version | component | ...
  items?: string; // element type when `type` is "array"
  system?: string;
  custom?: string;
}

export interface AllowedValue {
  id?: string;
  value?: string;
  name?: string;
}

export interface TransitionFieldMeta {
  required: boolean;
  name: string;
  fieldId?: string;
  hasDefaultValue?: boolean;
  schema: FieldSchema;
  allowedValues?: AllowedValue[];
  operations?: string[];
}

export interface Transition {
  id: string;
  name: string;
  to: IssueStatus;
  /** Present when transitions are fetched with expand=transitions.fields. */
  fields?: Record<string, TransitionFieldMeta>;
}

export interface Comment {
  id: string;
  author?: JiraUser;
  body?: unknown; // ADF
  created?: string;
  updated?: string;
}

export interface Filter {
  id: string;
  name: string;
  jql: string;
  favourite?: boolean;
}

// --- Changelog (issue history) ----------------------------------------------

/** One field change inside a changelog history entry. */
export interface ChangeItem {
  field: string; // e.g. "status", "assignee"
  fieldId?: string;
  fieldtype?: string; // "jira" | "custom"
  from?: string | null;
  fromString?: string | null;
  to?: string | null;
  toString?: string | null;
}

/** One changelog entry: a set of field changes made together at `created`. */
export interface ChangeHistory {
  id: string;
  author?: JiraUser;
  created: string; // ISO timestamp
  items: ChangeItem[];
}

/** Generic paginated response used by the agile + platform "search" endpoints. */
export interface Page<T> {
  values: T[];
  startAt?: number;
  maxResults?: number;
  total?: number;
  isLast?: boolean;
}
