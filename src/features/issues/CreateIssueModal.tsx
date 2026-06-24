import { useEffect, useState } from "react";
import {
  useProjects,
  useProjectIssueTypes,
  usePriorities,
} from "../../lib/jira/hooks";
import { useCreateIssue } from "../../lib/jira/mutations";
import { UserSelect } from "../../components/ui/UserSelect";
import { MarkdownEditor } from "../../components/MarkdownEditor";
import type { JiraUser } from "../../types/jira";

interface Props {
  onClose: () => void;
  onCreated: (key: string) => void;
}

export function CreateIssueModal({ onClose, onCreated }: Props) {
  const projects = useProjects();
  const [projectKey, setProjectKey] = useState("");
  const [issueTypeId, setIssueTypeId] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [priorityId, setPriorityId] = useState("");
  const [assignee, setAssignee] = useState<JiraUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  const issueTypes = useProjectIssueTypes(projectKey || undefined);
  const priorities = usePriorities();
  const create = useCreateIssue();

  const selectedProject = projects.data?.find((p) => p.key === projectKey);

  // Default to the first project once loaded.
  useEffect(() => {
    if (!projectKey && projects.data?.length) {
      setProjectKey(projects.data[0].key);
    }
  }, [projects.data, projectKey]);

  // Default to the first non-subtask issue type when types load.
  useEffect(() => {
    const types = issueTypes.data?.filter((t) => !t.subtask);
    if (types?.length && !types.some((t) => t.id === issueTypeId)) {
      setIssueTypeId(types[0].id);
    }
  }, [issueTypes.data, issueTypeId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedProject || !issueTypeId || !summary.trim()) return;
    setError(null);
    try {
      const created = await create.mutateAsync({
        projectId: selectedProject.id,
        issueTypeId,
        summary: summary.trim(),
        description: description.trim() || undefined,
        assigneeId: assignee?.accountId,
        priorityId: priorityId || undefined,
      });
      onCreated(created.key);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-6">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} aria-hidden />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-lg rounded-lg bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#dfe1e6] px-5 py-3">
          <h2 className="text-base font-semibold text-[#172b4d]">
            Create issue
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="grid h-7 w-7 place-items-center rounded text-[#5e6c84] hover:bg-[#ebecf0]"
          >
            ✕
          </button>
        </div>

        <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid grid-cols-2 gap-3">
            <Labeled label="Project">
              <select
                className={selectClass}
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value)}
              >
                {projects.isLoading && <option>Loading…</option>}
                {projects.data?.map((p) => (
                  <option key={p.id} value={p.key}>
                    {p.name} ({p.key})
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Issue type">
              <select
                className={selectClass}
                value={issueTypeId}
                onChange={(e) => setIssueTypeId(e.target.value)}
              >
                {issueTypes.isLoading && <option>Loading…</option>}
                {issueTypes.data
                  ?.filter((t) => !t.subtask)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </Labeled>
          </div>

          <Labeled label="Summary">
            <input
              autoFocus
              className={inputClass}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="What needs to be done?"
            />
          </Labeled>

          <Labeled label="Description">
            <MarkdownEditor
              value={description}
              onChange={setDescription}
              placeholder="Add more detail…"
              rows={5}
            />
          </Labeled>

          <div className="grid grid-cols-2 gap-3">
            <Labeled label="Priority">
              <select
                className={selectClass}
                value={priorityId}
                onChange={(e) => setPriorityId(e.target.value)}
              >
                <option value="">Default</option>
                {priorities.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Labeled>
            <Labeled label="Assignee">
              <UserSelect
                projectKey={projectKey || undefined}
                value={assignee}
                onChange={setAssignee}
              />
            </Labeled>
          </div>

          {error && (
            <div className="rounded border border-[#ffbdad] bg-[#ffebe6] px-3 py-2 text-sm text-[#bf2600]">
              {error}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[#dfe1e6] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded px-3 py-2 text-sm font-medium text-[#42526e] hover:bg-[#ebecf0]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!summary.trim() || !issueTypeId || create.isPending}
            className="rounded bg-[#0052cc] px-4 py-2 text-sm font-medium text-white hover:bg-[#0747a6] disabled:opacity-50"
          >
            {create.isPending ? "Creating…" : "Create"}
          </button>
        </div>
      </form>
    </div>
  );
}

const inputClass =
  "w-full rounded border border-[#dfe1e6] bg-white px-3 py-2 text-sm text-[#172b4d] outline-none focus:border-[#4c9aff]";
const selectClass = `${inputClass} appearance-none`;

function Labeled({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[#5e6c84]">
        {label}
      </span>
      {children}
    </label>
  );
}
