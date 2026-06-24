import { useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { open as openFileDialog } from "@tauri-apps/plugin-dialog";
import { useIssue, usePriorities } from "../../lib/jira/hooks";
import {
  useUpdateIssueFields,
  useAssignIssue,
  useUploadAttachments,
} from "../../lib/jira/mutations";
import { useSelectedIssue } from "../../lib/useSelectedIssue";
import { useActiveAccount } from "../../store/accounts";
import { Avatar } from "../../components/ui/Avatar";
import { UserSelect } from "../../components/ui/UserSelect";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { adfToMarkdown, markdownToAdf } from "../../lib/markdown";
import { AdfRenderer } from "../../lib/adfRender";
import { MarkdownEditor } from "../../components/MarkdownEditor";
import { TransitionControl } from "./TransitionControl";
import { CommentsSection } from "./CommentsSection";
import type { Issue, JiraUser } from "../../types/jira";

export function IssueDetailDrawer() {
  const { issueKey, closeIssue } = useSelectedIssue();
  const account = useActiveAccount();
  const { data: issue, isLoading, isError, error } = useIssue(issueKey);

  if (!issueKey) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/20" onClick={closeIssue} aria-hidden />
      <aside className="relative flex h-full w-[520px] max-w-[92vw] flex-col bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#dfe1e6] px-5 py-3">
          <div className="flex items-center gap-2">
            {issue?.fields.issuetype?.iconUrl && (
              <img src={issue.fields.issuetype.iconUrl} alt="" className="h-4 w-4" />
            )}
            <span className="text-sm font-semibold text-[#5e6c84]">
              {issueKey}
            </span>
          </div>
          <div className="flex items-center gap-1">
            {account && (
              <button
                onClick={() => void openUrl(`${account.baseUrl}/browse/${issueKey}`)}
                className="rounded px-2 py-1 text-xs font-medium text-[#0052cc] hover:bg-[#e9f2ff]"
              >
                Open in Jira ↗
              </button>
            )}
            <button
              onClick={closeIssue}
              className="grid h-7 w-7 place-items-center rounded text-[#5e6c84] hover:bg-[#ebecf0]"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {isLoading ? (
            <p className="text-sm text-[#5e6c84]">Loading issue…</p>
          ) : isError ? (
            <div className="rounded border border-[#ffbdad] bg-[#ffebe6] px-3 py-2 text-sm text-[#bf2600]">
              {(error as Error).message}
            </div>
          ) : issue ? (
            <IssueBody issue={issue} />
          ) : null}
        </div>
      </aside>
    </div>
  );
}

function IssueBody({ issue }: { issue: Issue }) {
  const updateFields = useUpdateIssueFields();
  const assign = useAssignIssue();
  const priorities = usePriorities();
  const { openIssue } = useSelectedIssue();
  const projectKey = issue.fields.project?.key;

  return (
    <>
      <EditableSummary issue={issue} onSave={updateFields} />

      <div className="mb-5">
        <TransitionControl
          issueKey={issue.key}
          status={issue.fields.status}
          projectKey={projectKey}
        />
      </div>

      <dl className="mb-5 grid grid-cols-[110px_1fr] items-center gap-y-3 text-sm">
        <Field label="Type">{issue.fields.issuetype?.name}</Field>

        <Field label="Assignee">
          <UserSelect
            projectKey={projectKey}
            value={issue.fields.assignee}
            disabled={assign.isPending}
            onChange={(user: JiraUser | null) =>
              assign.mutate({
                issueKey: issue.key,
                accountId: user?.accountId ?? null,
              })
            }
          />
        </Field>

        <Field label="Priority">
          <select
            value={issue.fields.priority?.id ?? ""}
            onChange={(e) =>
              updateFields.mutate({
                issueKey: issue.key,
                fields: { priority: { id: e.target.value } },
              })
            }
            className="rounded border border-[#dfe1e6] bg-white px-2 py-1 text-sm outline-none focus:border-[#4c9aff]"
          >
            {!issue.fields.priority && <option value="">—</option>}
            {priorities.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Reporter">
          <Person
            name={issue.fields.reporter?.displayName}
            user={issue.fields.reporter}
          />
        </Field>

        <Field label="Labels">
          <LabelEditor issue={issue} onSave={updateFields} />
        </Field>

        {!!issue.fields.components?.length && (
          <Field label="Components">
            <div className="flex flex-wrap gap-1">
              {issue.fields.components.map((c) => (
                <span
                  key={c.id}
                  className="rounded bg-[#ebecf0] px-1.5 py-0.5 text-xs text-[#42526e]"
                >
                  {c.name}
                </span>
              ))}
            </div>
          </Field>
        )}

        {issue.fields.parent && (
          <Field label="Parent">
            <button
              onClick={() => openIssue(issue.fields.parent!.key)}
              className="text-[#0052cc] hover:underline"
            >
              {issue.fields.parent.key} · {issue.fields.parent.fields?.summary}
            </button>
          </Field>
        )}
      </dl>

      <EditableDescription issue={issue} onSave={updateFields} />

      {!!issue.fields.subtasks?.length && (
        <SubtasksList issue={issue} onOpen={openIssue} />
      )}

      <AttachmentsList issue={issue} />

      <div className="mt-6 border-t border-[#f0f1f3] pt-4">
        <CommentsSection issueKey={issue.key} />
      </div>
    </>
  );
}

function EditableSummary({
  issue,
  onSave,
}: {
  issue: Issue;
  onSave: ReturnType<typeof useUpdateIssueFields>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(issue.fields.summary);

  async function save() {
    const next = value.trim();
    if (next && next !== issue.fields.summary) {
      await onSave.mutateAsync({ issueKey: issue.key, fields: { summary: next } });
    }
    setEditing(false);
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Enter") save();
          if (e.key === "Escape") {
            setValue(issue.fields.summary);
            setEditing(false);
          }
        }}
        className="mb-3 w-full rounded border border-[#4c9aff] px-2 py-1 text-lg font-semibold text-[#172b4d] outline-none"
      />
    );
  }
  return (
    <h2
      onClick={() => {
        setValue(issue.fields.summary);
        setEditing(true);
      }}
      title="Click to edit"
      className="mb-3 cursor-text rounded px-2 py-1 text-lg font-semibold leading-snug text-[#172b4d] hover:bg-[#f4f5f7]"
    >
      {issue.fields.summary}
    </h2>
  );
}

function EditableDescription({
  issue,
  onSave,
}: {
  issue: Issue;
  onSave: ReturnType<typeof useUpdateIssueFields>;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const hasDescription =
    !!issue.fields.description &&
    (issue.fields.description as { content?: unknown[] }).content?.length;

  async function save() {
    await onSave.mutateAsync({
      issueKey: issue.key,
      fields: { description: markdownToAdf(value) },
    });
    setEditing(false);
  }

  return (
    <div>
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5e6c84]">
        Description
      </h3>
      {editing ? (
        <div>
          <MarkdownEditor value={value} onChange={setValue} autoFocus rows={8} />
          <div className="mt-1 flex justify-end gap-2">
            <button
              onClick={() => setEditing(false)}
              className="rounded px-3 py-1.5 text-sm font-medium text-[#42526e] hover:bg-[#ebecf0]"
            >
              Cancel
            </button>
            <button
              onClick={save}
              disabled={onSave.isPending}
              className="rounded bg-[#0052cc] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#0747a6] disabled:opacity-50"
            >
              {onSave.isPending ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      ) : (
        <div
          onClick={() => {
            setValue(adfToMarkdown(issue.fields.description));
            setEditing(true);
          }}
          title="Click to edit"
          className="min-h-[1.5rem] cursor-text rounded px-2 py-1 leading-relaxed text-[#172b4d] hover:bg-[#f4f5f7]"
        >
          {hasDescription ? (
            <AdfRenderer doc={issue.fields.description} />
          ) : (
            <span className="italic text-[#7a869a]">No description.</span>
          )}
        </div>
      )}
    </div>
  );
}

function LabelEditor({
  issue,
  onSave,
}: {
  issue: Issue;
  onSave: ReturnType<typeof useUpdateIssueFields>;
}) {
  const labels = issue.fields.labels ?? [];
  const [input, setInput] = useState("");

  function commit(next: string[]) {
    onSave.mutate({ issueKey: issue.key, fields: { labels: next } });
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      {labels.map((l) => (
        <span
          key={l}
          className="flex items-center gap-1 rounded bg-[#ebecf0] px-1.5 py-0.5 text-xs text-[#42526e]"
        >
          {l}
          <button
            onClick={() => commit(labels.filter((x) => x !== l))}
            className="text-[#7a869a] hover:text-[#bf2600]"
            aria-label={`Remove ${l}`}
          >
            ✕
          </button>
        </span>
      ))}
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            const v = input.trim().replace(/\s+/g, "-");
            if (v && !labels.includes(v)) commit([...labels, v]);
            setInput("");
          }
        }}
        placeholder="Add label…"
        className="w-24 rounded border border-transparent px-1 py-0.5 text-xs outline-none hover:border-[#dfe1e6] focus:border-[#4c9aff]"
      />
    </div>
  );
}

function SubtasksList({
  issue,
  onOpen,
}: {
  issue: Issue;
  onOpen: (key: string) => void;
}) {
  return (
    <div className="mt-5">
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#5e6c84]">
        Subtasks ({issue.fields.subtasks!.length})
      </h3>
      <div className="overflow-hidden rounded border border-[#dfe1e6]">
        {issue.fields.subtasks!.map((st) => (
          <button
            key={st.id}
            onClick={() => onOpen(st.key)}
            className="flex w-full items-center gap-2 border-b border-[#f0f1f3] px-2 py-1.5 text-left last:border-0 hover:bg-[#f4f5f7]"
          >
            {st.fields.issuetype?.iconUrl && (
              <img src={st.fields.issuetype.iconUrl} alt="" className="h-4 w-4" />
            )}
            <span className="w-20 shrink-0 text-xs text-[#5e6c84]">{st.key}</span>
            <span className="flex-1 truncate text-sm text-[#172b4d]">
              {st.fields.summary}
            </span>
            <StatusBadge status={st.fields.status} />
          </button>
        ))}
      </div>
    </div>
  );
}

function AttachmentsList({ issue }: { issue: Issue }) {
  const upload = useUploadAttachments();
  const attachments = issue.fields.attachment ?? [];

  async function pickAndUpload() {
    const selected = await openFileDialog({ multiple: true });
    if (!selected) return;
    const paths = Array.isArray(selected) ? selected : [selected];
    if (paths.length) upload.mutate({ issueKey: issue.key, paths });
  }

  return (
    <div className="mt-5">
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-[#5e6c84]">
          Attachments ({attachments.length})
        </h3>
        <button
          onClick={pickAndUpload}
          disabled={upload.isPending}
          className="rounded px-2 py-1 text-xs font-medium text-[#0052cc] hover:bg-[#e9f2ff] disabled:opacity-50"
        >
          {upload.isPending ? "Uploading…" : "+ Attach files"}
        </button>
      </div>
      <div className="space-y-1">
        {attachments.map((a) => (
          <button
            key={a.id}
            onClick={() => a.content && void openUrl(a.content)}
            className="flex w-full items-center gap-2 rounded border border-[#dfe1e6] px-2 py-1.5 text-left hover:bg-[#f4f5f7]"
          >
            <span className="flex-1 truncate text-sm text-[#0052cc]">
              {a.filename}
            </span>
            {a.size != null && (
              <span className="text-xs text-[#7a869a]">{formatBytes(a.size)}</span>
            )}
          </button>
        ))}
        {attachments.length === 0 && (
          <p className="text-sm italic text-[#7a869a]">No attachments.</p>
        )}
      </div>
      {upload.isError && (
        <p className="mt-1 text-xs text-[#bf2600]">
          {(upload.error as Error).message}
        </p>
      )}
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <dt className="self-start pt-1 text-[#7a869a]">{label}</dt>
      <dd className="text-[#172b4d]">{children ?? "—"}</dd>
    </>
  );
}

function Person({ name, user }: { name?: string; user?: JiraUser | null }) {
  if (!name) return <span className="text-[#7a869a]">Unassigned</span>;
  return (
    <span className="flex items-center gap-1.5">
      <Avatar user={user} size={20} />
      {name}
    </span>
  );
}
