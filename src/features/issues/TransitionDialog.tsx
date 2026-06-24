import { useEffect, useState } from "react";
import { useTransitionIssue } from "../../lib/jira/mutations";
import { UserSelect } from "../../components/ui/UserSelect";
import { MarkdownEditor } from "../../components/MarkdownEditor";
import { markdownToAdf } from "../../lib/markdown";
import type {
  Transition,
  TransitionFieldMeta,
  JiraUser,
} from "../../types/jira";

interface Props {
  issueKey: string;
  projectKey?: string;
  transition: Transition;
  onClose: () => void;
  onDone: () => void;
}

/** Required fields on a transition (those a user must fill in). */
export function requiredInputFields(
  transition: Transition,
): [string, TransitionFieldMeta][] {
  return Object.entries(transition.fields ?? {}).filter(
    ([, meta]) => meta.required,
  );
}

/** Whether picking this transition needs a screen before it can be applied. */
export function transitionNeedsScreen(transition: Transition): boolean {
  return requiredInputFields(transition).some((e) => !e[1].hasDefaultValue);
}

export function TransitionDialog({
  issueKey,
  projectKey,
  transition,
  onClose,
  onDone,
}: Props) {
  const fields = requiredInputFields(transition);
  const runTransition = useTransitionIssue();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Default single-select fields to their first allowed value.
  useEffect(() => {
    const init: Record<string, unknown> = {};
    fields.forEach(([id, meta]) => {
      if (
        meta.schema.type !== "array" &&
        meta.schema.type !== "user" &&
        meta.allowedValues?.length
      ) {
        const first = meta.allowedValues[0];
        init[id] = first.id ?? first.value;
      }
    });
    setValues(init);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transition.id]);

  function setValue(id: string, v: unknown) {
    setValues((prev) => ({ ...prev, [id]: v }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payloadFields: Record<string, unknown> = {};
    for (const [id, meta] of fields) {
      const formatted = formatValue(meta, id, values[id]);
      if (formatted !== undefined && formatted !== null) {
        payloadFields[id] = formatted;
      }
    }
    const update = comment.trim()
      ? { comment: [{ add: { body: markdownToAdf(comment) } }] }
      : undefined;

    try {
      await runTransition.mutateAsync({
        issueKey,
        transitionId: transition.id,
        payload: { fields: payloadFields, update },
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-6">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} aria-hidden />
      <form
        onSubmit={handleSubmit}
        className="relative w-full max-w-md rounded-lg bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-[#dfe1e6] px-5 py-3">
          <h2 className="text-base font-semibold text-[#172b4d]">
            {transition.name}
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
          {fields.map(([id, meta]) => (
            <label key={id} className="block">
              <span className="mb-1 block text-xs font-semibold text-[#5e6c84]">
                {meta.name}
                {meta.required && <span className="text-[#bf2600]"> *</span>}
              </span>
              <FieldInput
                meta={meta}
                value={values[id]}
                projectKey={projectKey}
                onChange={(v) => setValue(id, v)}
              />
            </label>
          ))}

          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-[#5e6c84]">
              Comment (optional)
            </span>
            <MarkdownEditor value={comment} onChange={setComment} rows={3} />
          </label>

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
            disabled={runTransition.isPending}
            className="rounded bg-[#0052cc] px-4 py-2 text-sm font-medium text-white hover:bg-[#0747a6] disabled:opacity-50"
          >
            {runTransition.isPending ? "Applying…" : transition.name}
          </button>
        </div>
      </form>
    </div>
  );
}

function FieldInput({
  meta,
  value,
  projectKey,
  onChange,
}: {
  meta: TransitionFieldMeta;
  value: unknown;
  projectKey?: string;
  onChange: (v: unknown) => void;
}) {
  const { type, items } = meta.schema;
  const selectClass =
    "w-full rounded border border-[#dfe1e6] bg-white px-2 py-1.5 text-sm outline-none focus:border-[#4c9aff]";

  if (type === "user") {
    return (
      <UserSelect
        projectKey={projectKey}
        value={(value as JiraUser) ?? null}
        onChange={(u) => onChange(u)}
      />
    );
  }

  if (type === "array" && meta.allowedValues?.length) {
    const selected = (value as string[]) ?? [];
    return (
      <select
        multiple
        className={`${selectClass} h-28`}
        value={selected}
        onChange={(e) =>
          onChange(Array.from(e.target.selectedOptions).map((o) => o.value))
        }
      >
        {meta.allowedValues.map((v) => (
          <option key={v.id ?? v.value} value={v.id ?? v.value}>
            {v.value ?? v.name ?? v.id}
          </option>
        ))}
      </select>
    );
  }

  if (type === "array" && items === "string") {
    return (
      <input
        className={selectClass}
        placeholder="Comma-separated"
        value={((value as string[]) ?? []).join(", ")}
        onChange={(e) =>
          onChange(
            e.target.value
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          )
        }
      />
    );
  }

  if (meta.allowedValues?.length) {
    return (
      <select
        className={selectClass}
        value={(value as string) ?? ""}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">—</option>
        {meta.allowedValues.map((v) => (
          <option key={v.id ?? v.value} value={v.id ?? v.value}>
            {v.value ?? v.name ?? v.id}
          </option>
        ))}
      </select>
    );
  }

  if (type === "number") {
    return (
      <input
        type="number"
        className={selectClass}
        value={(value as string) ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  if (type === "date" || type === "datetime") {
    return (
      <input
        type={type === "date" ? "date" : "datetime-local"}
        className={selectClass}
        value={(value as string) ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }

  // Fallback: free text.
  return (
    <input
      className={selectClass}
      value={(value as string) ?? ""}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function formatValue(
  meta: TransitionFieldMeta,
  fieldId: string,
  raw: unknown,
): unknown {
  const { type, items } = meta.schema;

  if (type === "user") {
    const user = raw as JiraUser | null;
    return user ? { accountId: user.accountId } : undefined;
  }
  if (type === "array") {
    const arr = (raw as string[]) ?? [];
    if (!arr.length) return undefined;
    return items === "string" ? arr : arr.map((id) => ({ id }));
  }
  if (type === "number") {
    return raw === "" || raw == null ? undefined : Number(raw);
  }
  if (type === "string") {
    if (!raw) return undefined;
    if (fieldId === "description") return markdownToAdf(raw as string);
    return raw;
  }
  if (type === "date" || type === "datetime") {
    return raw || undefined;
  }
  // Single object reference (resolution, priority, option, version, …).
  return raw ? { id: raw } : undefined;
}
